import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Logo } from '../components/Logo';
import { Texto } from '../components/Texto';
import { Botao } from '../components/ui';
import { definirAjuste, listarContas, salvarConta } from '../db/banco';
import { espaco, fonte, raio, useTema } from '../tema';
import { AreaTeclado } from '../components/AreaTeclado';
import { Tocavel } from '../components/Tocavel';
import { OPCOES_TRATAMENTO, type Tratamento } from '../utils/tratamento';

/** Tela da primeira abertura: pergunta o nome e o saldo atual da carteira. */
export default function BoasVindas() {
  const db = useSQLiteContext();
  const { c, setNome } = useTema();
  const insets = useSafeAreaInsets();
  const [nome, setNomeLocal] = useState('');
  const [saldo, setSaldo] = useState('');
  const [tratamento, setTratamento] = useState<Tratamento>('neutro');


  async function comecar() {
    const centavos = Math.round(parseFloat(saldo.replace(/\./g, '').replace(',', '.')) * 100);
    if (Number.isFinite(centavos) && centavos !== 0) {
      const [carteira] = await listarContas(db);
      if (carteira) {
        await salvarConta(db, { ...carteira, saldoInicial: centavos, ativa: true });
      }
    }
    await definirAjuste(db, 'tratamento', tratamento);
    setNome(nome.trim());
    router.replace('/');
  }

  const campo = {
    backgroundColor: '#1C1D20',
    borderWidth: 1,
    borderColor: '#2C2D31',
    borderRadius: raio.md,
    paddingHorizontal: espaco.md,
    paddingVertical: 14,
    color: '#fff',
    fontFamily: fonte.semi,
    fontSize: 17,
    marginTop: espaco.sm,
  } as const;

  return (
    <View style={{ flex: 1, backgroundColor: '#09090B' }}>
      <StatusBar style="light" />
      <AreaTeclado>
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, padding: espaco.lg, paddingTop: insets.top + espaco.xl, justifyContent: 'center' }}
          keyboardShouldPersistTaps="handled"
        >
          <Animated.View entering={FadeIn.duration(320)} style={{ alignSelf: 'flex-start' }}>
            <Logo tamanho={64} comNome />
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(150).duration(320)}>
            <Texto variante="destaque" cor="#fff" style={{ marginTop: espaco.lg, fontSize: 36, lineHeight: 42 }}>
              Seu dinheiro,{'\n'}<Texto variante="destaque" cor={c.destaque} style={{ fontSize: 36 }}>organizado.</Texto>
            </Texto>
          </Animated.View>
          <Animated.View entering={FadeInDown.delay(250).duration(320)}>
            <Texto variante="corpo" cor="#9A9CA3" style={{ marginTop: espaco.sm, lineHeight: 22 }}>
              Registre gastos em segundos, acompanhe seus limites e tire dúvidas com o assistente.
            </Texto>
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(350).duration(320)} style={{ marginTop: espaco.xl }}>
            <Texto variante="rotulo" cor="rgba(255,255,255,0.8)">
              Como quer ser chamado?
            </Texto>
            <TextInput
              style={campo}
              value={nome}
              onChangeText={setNomeLocal}
              placeholder="Seu nome"
              placeholderTextColor="rgba(255,255,255,0.5)"
              maxLength={24}
              autoCapitalize="words"
            />
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(400).duration(320)} style={{ marginTop: espaco.md }}>
            <Texto variante="rotulo" cor="rgba(255,255,255,0.8)">
              Nas notificações, te chamo de...
            </Texto>
            <View style={{ flexDirection: 'row', gap: espaco.sm, marginTop: espaco.sm }}>
              {OPCOES_TRATAMENTO.map((o) => {
                const ativo = o.valor === tratamento;
                return (
                  <Tocavel
                    key={o.valor}
                    onPress={() => setTratamento(o.valor)}
                    style={{ flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: raio.md, borderWidth: 1.5, borderColor: ativo ? c.destaque : '#2C2D31', backgroundColor: ativo ? 'rgba(255,255,255,0.08)' : '#1C1D20' }}
                  >
                    <Texto variante="forte" cor={ativo ? '#fff' : 'rgba(255,255,255,0.7)'}>
                      {o.valor === 'neutro' ? 'Pelo nome' : o.rotulo}
                    </Texto>
                  </Tocavel>
                );
              })}
            </View>
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(450).duration(320)} style={{ marginTop: espaco.md }}>
            <Texto variante="rotulo" cor="rgba(255,255,255,0.8)">
              Quanto tem na carteira hoje? (opcional)
            </Texto>
            <TextInput
              style={campo}
              value={saldo}
              onChangeText={setSaldo}
              placeholder="R$ 0,00"
              placeholderTextColor="rgba(255,255,255,0.5)"
              keyboardType="decimal-pad"
            />
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(550).duration(320)} style={{ marginTop: espaco.lg }}>
            <Botao texto="Começar" icone="arrow-right" desativado={!nome.trim()} onPress={comecar} />
          </Animated.View>
        </ScrollView>
      </AreaTeclado>
    </View>
  );
}
