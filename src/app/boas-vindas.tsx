import { StatusBar } from 'expo-status-bar';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState, type ReactNode } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, FadeInRight } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AreaTeclado } from '../components/AreaTeclado';
import { IntroHistorias } from '../components/IntroHistorias';
import { Texto } from '../components/Texto';
import { Tocavel } from '../components/Tocavel';
import { Botao, Icone } from '../components/ui';
import { definirAjuste, listarContas, obterAjustes, salvarConta } from '../db/banco';
import { espaco, fonte, raio, useTema } from '../tema';
import { pedirPermissao } from '../utils/notificacoes';
import { lerTratamento, OPCOES_TRATAMENTO, type Tratamento } from '../utils/tratamento';

type Passo = 'intro' | 'nome' | 'tratamento' | 'saldo' | 'avisos';
const PASSOS_NOVO: Passo[] = ['intro', 'nome', 'tratamento', 'saldo', 'avisos'];

const FUNDO = '#09090B';
const CARD = '#1C1D20';
const BORDA = '#2C2D31';
const TEXTO_SEC = '#9A9CA3';

/** Primeira abertura: apresenta o app em histórias animadas e depois pergunta nome, tratamento, saldo e avisos. */
export default function BoasVindas() {
  const db = useSQLiteContext();
  const { c, setNome } = useTema();
  const insets = useSafeAreaInsets();
  const [nome, setNomeLocal] = useState('');
  const [saldo, setSaldo] = useState('');
  const [tratamento, setTratamento] = useState<Tratamento>('neutro');
  const [avisosOk, setAvisosOk] = useState(false);
  // quem saiu e está voltando: os dados continuam aqui, então só pede o nome
  const [voltando, setVoltando] = useState(false);
  const [i, setI] = useState(0);

  // confere de novo ao voltar da tela de backup (restaurou: agora é "voltando")
  useFocusEffect(
    useCallback(() => {
      db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM transacoes')
        .then(async (r) => {
          if (!r?.n) return;
          const aj = await obterAjustes(db);
          setVoltando(true);
          setI(0);
          setTratamento(lerTratamento(aj.tratamento));
          if (aj.nome) setNomeLocal((n) => n || aj.nome);
        })
        .catch(() => {});
    }, [db]),
  );

  const passos: Passo[] = voltando ? ['nome'] : PASSOS_NOVO;
  const passo = passos[Math.min(i, passos.length - 1)];
  const avancar = () => {
    const prox = Math.min(i + 1, passos.length - 1);
    setI(prox);
    // chegou no passo dos avisos: já abre a janela de permissão do Android
    if (passos[prox] === 'avisos' && !avisosOk) setTimeout(permitirAvisos, 450);
  };
  const voltar = () => setI((x) => Math.max(x - 1, 0));

  async function comecar() {
    const centavos = Math.round(parseFloat(saldo.replace(/\./g, '').replace(',', '.')) * 100);
    if (!voltando && Number.isFinite(centavos) && centavos !== 0) {
      const [carteira] = await listarContas(db);
      if (carteira) await salvarConta(db, { ...carteira, saldoInicial: centavos, ativa: true });
    }
    await definirAjuste(db, 'tratamento', tratamento);
    setNome(nome.trim());
    router.replace('/');
  }

  async function permitirAvisos() {
    const ok = await pedirPermissao();
    setAvisosOk(ok);
    await definirAjuste(db, 'pediuAvisos', '1');
  }

  const campo = {
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDA,
    borderRadius: raio.md,
    paddingHorizontal: espaco.md,
    paddingVertical: 16,
    color: '#fff',
    fontFamily: fonte.semi,
    fontSize: 20,
    marginTop: espaco.lg,
  } as const;

  const primeiroNome = nome.trim().split(' ')[0];

  if (passo === 'intro')
    return (
      <>
        <StatusBar style="light" />
        <IntroHistorias destaque={c.destaque} onComecar={avancar} onJaTenho={() => router.push('/backup')} />
      </>
    );

  return (
    <View style={{ flex: 1, backgroundColor: FUNDO }}>
      <StatusBar style="light" />
      <AreaTeclado>
        {/* topo: voltar + progresso */}
        <View style={{ paddingTop: insets.top + espaco.sm, paddingHorizontal: espaco.lg, flexDirection: 'row', alignItems: 'center', minHeight: 56 }}>
          {i > 0 ? (
            <Tocavel onPress={voltar} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: CARD, alignItems: 'center', justifyContent: 'center' }}>
              <Icone nome="chevron-left" size={24} color="#fff" />
            </Tocavel>
          ) : (
            <View style={{ width: 40 }} />
          )}
          <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
            {passos.length > 1 &&
              passos.slice(1).map((p, k0) => { const k = k0 + 1; return (
                <View key={p} style={{ height: 6, width: k === i ? 22 : 6, borderRadius: 3, backgroundColor: k <= i ? c.destaque : BORDA }} />
              ); })}
          </View>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: espaco.lg, paddingBottom: insets.bottom + espaco.lg }} keyboardShouldPersistTaps="handled">
          <Animated.View key={passo} entering={FadeInRight.duration(300).easing(Easing.out(Easing.cubic))} style={{ flex: 1 }}>
            {passo === 'nome' && (
              <Pergunta titulo={voltando ? 'Que bom te ver de volta!' : 'Como quer ser chamado?'} texto={voltando ? 'Seus lançamentos continuam aqui. Digite seu nome para entrar.' : 'É assim que o app vai falar com você.'}>
                <TextInput style={campo} value={nome} onChangeText={setNomeLocal} placeholder="Seu nome" placeholderTextColor="rgba(255,255,255,0.4)" maxLength={24} autoCapitalize="words" autoFocus returnKeyType="next" onSubmitEditing={() => nome.trim() && (voltando ? comecar() : avancar())} />
              </Pergunta>
            )}

            {passo === 'tratamento' && (
              <Pergunta titulo={`Prazer, ${primeiroNome}!`} texto="Nas notificações, te chamo de...">
                <View style={{ gap: espaco.sm, marginTop: espaco.lg }}>
                  {OPCOES_TRATAMENTO.map((o, k) => {
                    const ativo = o.valor === tratamento;
                    const exemplo = o.valor === 'neutro' ? `E aí, ${primeiroNome}! 👋` : `E aí, ${o.rotulo.toLowerCase()}! 👋`;
                    return (
                      <Animated.View key={o.valor} entering={FadeInDown.delay(80 + k * 60).duration(260)}>
                        <Tocavel
                          vibrar
                          onPress={() => setTratamento(o.valor)}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: espaco.md, borderRadius: raio.lg, borderWidth: 1.5, borderColor: ativo ? c.destaque : BORDA, backgroundColor: ativo ? 'rgba(255,255,255,0.07)' : CARD }}
                        >
                          <View style={{ flex: 1 }}>
                            <Texto variante="subtitulo" cor="#fff">
                              {o.valor === 'neutro' ? 'Pelo nome' : o.rotulo}
                            </Texto>
                            <Texto variante="legenda" cor={TEXTO_SEC} style={{ marginTop: 2 }}>
                              {exemplo}
                            </Texto>
                          </View>
                          <Icone nome={ativo ? 'check-circle' : 'circle-outline'} size={24} color={ativo ? c.destaque : BORDA} />
                        </Tocavel>
                      </Animated.View>
                    );
                  })}
                </View>
              </Pergunta>
            )}

            {passo === 'saldo' && (
              <Pergunta titulo="Quanto tem na carteira hoje?" texto="Opcional. Serve de ponto de partida para o saldo; dá para ajustar depois em Contas.">
                <TextInput style={campo} value={saldo} onChangeText={setSaldo} placeholder="R$ 0,00" placeholderTextColor="rgba(255,255,255,0.4)" keyboardType="decimal-pad" autoFocus />
              </Pergunta>
            )}

            {passo === 'avisos' && (
              <Pergunta titulo="Posso te avisar?" texto="Só o que importa: compra registrada, conta que vence amanhã e a retrospectiva do mês.">
                <View style={{ gap: espaco.sm, marginTop: espaco.lg }}>
                  {[
                    { i: 'receipt-text-check-outline', t: 'Compra registrada', d: 'E aí, parceiro! Sua compra de R$ 25,90 na padaria entrou 🧾' },
                    { i: 'calendar-alert', t: 'Vencimentos', d: 'Fatura Nubank vence amanhã' },
                    { i: 'movie-open-outline', t: 'Retrospectiva', d: 'Seu novembro em slides 🎬' },
                  ].map((x, k) => (
                    <Animated.View key={x.t} entering={FadeInDown.delay(100 + k * 80).duration(280)} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: CARD, borderRadius: raio.lg, padding: espaco.md }}>
                      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.destaque + '22', alignItems: 'center', justifyContent: 'center' }}>
                        <Icone nome={x.i} size={22} color={c.destaque} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Texto variante="forte" cor="#fff">
                          {x.t}
                        </Texto>
                        <Texto variante="legenda" cor={TEXTO_SEC} numberOfLines={1}>
                          {x.d}
                        </Texto>
                      </View>
                    </Animated.View>
                  ))}
                </View>
                {avisosOk && (
                  <Animated.View entering={FadeIn.duration(220)} style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: espaco.md }}>
                    <Icone nome="check-circle" size={20} color={c.destaque} />
                    <Texto variante="forte" cor="#fff">
                      Avisos ligados
                    </Texto>
                  </Animated.View>
                )}
              </Pergunta>
            )}
          </Animated.View>

          {/* botões de baixo */}
          <View style={{ marginTop: espaco.lg }}>
            {passo === 'nome' && <Botao texto={voltando ? 'Entrar' : 'Continuar'} icone="arrow-right" desativado={!nome.trim()} onPress={voltando ? comecar : avancar} />}
            {(passo === 'tratamento' || passo === 'saldo') && <Botao texto={passo === 'saldo' && !saldo.trim() ? 'Pular' : 'Continuar'} icone="arrow-right" onPress={avancar} />}
            {passo === 'avisos' &&
              (avisosOk ? (
                <Botao texto="Começar" icone="rocket-launch-outline" onPress={comecar} />
              ) : (
                <>
                  <Botao texto="Permitir avisos" icone="bell-ring-outline" onPress={permitirAvisos} />
                  <Tocavel onPress={comecar} style={{ alignSelf: 'center', padding: espaco.md }}>
                    <Texto variante="forte" cor={TEXTO_SEC}>
                      Agora não
                    </Texto>
                  </Tocavel>
                </>
              ))}
          </View>
        </ScrollView>
      </AreaTeclado>
    </View>
  );
}

function Pergunta({ titulo, texto, children }: { titulo: string; texto: string; children: ReactNode }) {
  return (
    <View style={{ paddingTop: espaco.xl }}>
      <Texto variante="destaque" cor="#fff" style={{ fontSize: 32, lineHeight: 38 }}>
        {titulo}
      </Texto>
      <Texto variante="corpo" cor={TEXTO_SEC} style={{ marginTop: espaco.sm, lineHeight: 22 }}>
        {texto}
      </Texto>
      {children}
    </View>
  );
}

