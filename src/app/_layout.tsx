import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { router, Stack } from 'expo-router';
import * as ScreenCapture from 'expo-screen-capture';
import { useEffect, useState } from 'react';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { Bloqueio } from '../components/Bloqueio';
import { Carregando } from '../components/Carregando';
import { ToastHost } from '../components/Toast';
import { BotaoCirculo } from '../components/ui';
import { migrarBanco, NOME_BANCO } from '../db/banco';
import { aplicarChaveDoBanco } from '../db/cifra';
import { fonte, TemaProvider, useTema } from '../tema';

function Navegacao() {
  const { c, escuro, pronto, bloquearPrints } = useTema();

  // FLAG_SECURE no Android: tela preta em prints, gravações e na lista de apps recentes
  useEffect(() => {
    (bloquearPrints ? ScreenCapture.preventScreenCaptureAsync() : ScreenCapture.allowScreenCaptureAsync()).catch(() => {});
  }, [bloquearPrints]);

  // a tela de carregamento fica um instante a mais para a transição ficar suave
  const [intro, setIntro] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setIntro(false), 1400);
    return () => clearTimeout(t);
  }, []);

  if (!pronto) return <Carregando />;

  return (
    <View style={{ flex: 1, backgroundColor: c.fundo }}>
      <StatusBar style={escuro ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.fundo },
          headerShadowVisible: false,
          headerTintColor: c.texto,
          headerTitleStyle: { fontFamily: fonte.negrito, fontSize: 18 },
          contentStyle: { backgroundColor: c.fundo },
          animation: 'slide_from_right',
          // botão de voltar redondo em todas as telas empilhadas
          headerLeft: ({ canGoBack }) =>
            canGoBack ? (
              <View style={{ marginRight: 12 }}>
                <BotaoCirculo icone="chevron-left" tamanho={40} rotulo="Voltar" onPress={() => router.back()} />
              </View>
            ) : null,
          headerBackVisible: false,
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="boas-vindas" options={{ headerShown: false, gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="transacao" options={{ headerShown: false, presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="mais" options={{ headerShown: false }} />
        <Stack.Screen name="relatorio" options={{ headerShown: false }} />
        <Stack.Screen name="evolucao" options={{ headerShown: false }} />
        <Stack.Screen name="categorias" options={{ title: 'Categorias' }} />
        <Stack.Screen name="categoria" options={{ title: 'Categoria', presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="servico" options={{ title: 'Serviço', presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="cartao" options={{ headerShown: false }} />
        <Stack.Screen name="dividas" options={{ title: 'Quem me deve' }} />
        <Stack.Screen name="caixinha" options={{ title: 'Caixinha', presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="recorrente" options={{ title: 'Gasto fixo', presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="backup" options={{ title: 'Backup criptografado' }} />
        <Stack.Screen name="retrospectiva" options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade' }} />
        <Stack.Screen name="contas" options={{ title: 'Contas' }} />
        <Stack.Screen name="conta" options={{ title: 'Conta', presentation: 'modal', animation: 'slide_from_bottom' }} />
      </Stack>
      <ToastHost />
      <Bloqueio />
      {intro && <Carregando />}
    </View>
  );
}

/** Primeiro a chave do SQLCipher (no APK), depois as migrações. */
async function iniciarBanco(db: Parameters<typeof migrarBanco>[0]) {
  await aplicarChaveDoBanco(db);
  await migrarBanco(db);
}

export default function RootLayout() {
  const [fontesProntas] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });
  if (!fontesProntas) return null;

  return (
    <SQLiteProvider databaseName={NOME_BANCO} onInit={iniciarBanco}>
      <TemaProvider>
        <Navegacao />
      </TemaProvider>
    </SQLiteProvider>
  );
}
