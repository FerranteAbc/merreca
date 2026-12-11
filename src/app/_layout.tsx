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
import { useCallback, useEffect, useState } from 'react';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { Bloqueio } from '../components/Bloqueio';
import { Carregando } from '../components/Carregando';
import { ToastHost } from '../components/Toast';
import { AvisoHost } from '../components/Aviso';
import { BotaoCirculo } from '../components/ui';
import { definirAjuste, migrarBanco, NOME_BANCO } from '../db/banco';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { ModoProvider, NOME_BANCO_DISFARCE, useModo } from '../seguranca/modo';
import { aplicarChaveDoBanco } from '../db/cifra';
import { fonte, TemaProvider, useTema } from '../tema';

// abrindo por um atalho (merreca://transacao), as abas ficam por baixo: o voltar não fecha o app
export const unstable_settings = { initialRouteName: '(tabs)' };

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
        <Stack.Screen name="notificacoes" options={{ title: 'Notificações' }} />
        <Stack.Screen name="patrimonio" options={{ headerShown: false }} />
        <Stack.Screen name="simuladores" options={{ headerShown: false }} />
        <Stack.Screen name="anual" options={{ headerShown: false }} />
        <Stack.Screen name="seguranca" options={{ title: 'Segurança' }} />
        <Stack.Screen name="agenda" options={{ headerShown: false }} />
        <Stack.Screen name="conquistas" options={{ headerShown: false }} />
        <Stack.Screen name="permissoes" options={{ headerShown: false }} />
        <Stack.Screen name="assinaturas" options={{ headerShown: false }} />
        <Stack.Screen name="desafios" options={{ headerShown: false }} />
        <Stack.Screen name="lista-compras" options={{ title: 'Lista de compras' }} />
        <Stack.Screen name="casal" options={{ title: 'Modo casal' }} />
        <Stack.Screen name="limites" options={{ title: 'Limites por categoria' }} />
        <Stack.Screen name="caixinhas" options={{ title: 'Caixinhas' }} />
        <Stack.Screen name="fixos" options={{ title: 'Gastos fixos' }} />
        <Stack.Screen name="agenda-item" options={{ title: 'Na agenda', presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="leitor" options={{ title: 'Compras dos bancos' }} />
        <Stack.Screen name="permissao-leitor" options={{ headerShown: false, presentation: 'modal' }} />
        <Stack.Screen name="eventos" options={{ title: 'Viagens e eventos' }} />
        <Stack.Screen name="evento" options={{ title: 'Evento' }} />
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
      <AvisoHost />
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

/** Abre o banco certo: o real, ou o de disfarce quando foi usado o PIN de disfarce. */
function Raiz() {
  const { disfarce, ajustesDisfarce } = useModo();

  const iniciarDisfarce = useCallback(
    async (db: Parameters<typeof migrarBanco>[0]) => {
      await iniciarBanco(db);
      // mesma aparência do app real, e bloqueio ligado para continuar parecendo normal
      for (const [k, v] of Object.entries(ajustesDisfarce)) await definirAjuste(db, k, v);
      await definirAjuste(db, 'bloqueio', '1');
    },
    [ajustesDisfarce],
  );

  return (
    // a key troca o banco inteiro: tudo abaixo é montado de novo com os dados do outro arquivo
    <SQLiteProvider key={disfarce ? 'disfarce' : 'real'} databaseName={disfarce ? NOME_BANCO_DISFARCE : NOME_BANCO} onInit={disfarce ? iniciarDisfarce : iniciarBanco}>
      <TemaProvider>
        <Navegacao />
      </TemaProvider>
    </SQLiteProvider>
  );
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
    <KeyboardProvider>
      <ModoProvider>
        <Raiz />
      </ModoProvider>
    </KeyboardProvider>
  );
}
