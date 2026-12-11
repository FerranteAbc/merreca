import Constants from 'expo-constants';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ScrollView, Share, Switch, TextInput, View } from 'react-native';
import Animated, { FadeInDown, FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Texto } from '../components/Texto';
import { Tocavel } from '../components/Tocavel';
import { autenticar, biometriaDisponivel } from '../components/Bloqueio';
import { mostrarToast } from '../components/Toast';
import { BotaoCirculo, Icone, Segmentado } from '../components/ui';
import { apagarDados, definirAjuste, obterAjustes, todasTransacoes } from '../db/banco';
import { pedirPermissao, reagendarAvisos } from '../utils/notificacoes';
import { bancoEstaCifrado } from '../db/cifra';
import { FUNDOS, obterFundo } from '../tema/fundos';
import { ACENTOS, espaco, fonte, raio, useTema, type Acento, type PreferenciaTema } from '../tema';
import { FundoGradiente } from '../components/FundoGradiente';
import { apagarFotoPerfil, escolherFotoPerfil } from '../utils/fotoPerfil';
import { Opcao, Secao } from '../components/Opcao';
import { lerTratamento, OPCOES_TRATAMENTO, type Tratamento } from '../utils/tratamento';
import { LeitorNotificacoes } from '../../modules/leitor-notificacoes';
import { limparAcessos, removerPin, zerarTrava } from '../seguranca/pin';
import { useModo } from '../seguranca/modo';
import { Folha } from '../components/Folha';
import { removerEventosDaAgenda } from '../utils/agendaCelular';
import { encerrarSessao } from '../seguranca/sessao';
import { useConquistas } from '../utils/useConquistas';
import { conquistaDoPremio, type Premio } from '../db/conquistas';
import { MOLDURAS } from '../tema/molduras';
import { Avatar } from '../components/Avatar';
import { avisar } from '../components/Aviso';

export default function TelaAjustes() {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const { c, escuro, nome, setNome, preferencia, setPreferencia, ocultarValores, setOcultarValores, bloqueio, setBloqueio, fundoInicio, setFundoInicio, bloquearPrints, setBloquearPrints, acento, setAcento, foto, setFoto } = useTema();
  const [nomeLocal, setNomeLocal] = useState(nome);
  const [editandoNome, setEditandoNome] = useState(false);
  const [numeros, setNumeros] = useState({ transacoes: 0, contas: 0, limites: 0 });
  const [lembreteDiario, setLembreteDiario] = useState(false);
  const [avisoVencimentos, setAvisoVencimentos] = useState(false);
  const [tratamento, setTratamento] = useState<Tratamento>('neutro');
  const { disfarce } = useModo();
  const [avisoRetro, setAvisoRetro] = useState(true);
  const [folha, setFolha] = useState<null | 'sair' | 'apagar'>(null);
  const { liberado, testador, recarregar: recarregarConquistas } = useConquistas();
  const [toquesVersao, setToquesVersao] = useState(0);
  const { moldura, setMoldura } = useTema();

  /** Item bloqueado: diz o que falta e leva às conquistas. */
  function bloqueado(tipo: Premio['tipo'], id: string) {
    const cq = conquistaDoPremio(tipo, id);
    mostrarToast(cq ? `Libere com a conquista "${cq.titulo}"` : 'Bloqueado');
    router.push('/conquistas');
  }

  /** Modo testador: 7 toques na versão liberam todos os prêmios (só neste celular). */
  async function tocarVersao() {
    const n = toquesVersao + 1;
    setToquesVersao(n);
    if (n < 7) {
      if (n >= 4) mostrarToast(`Mais ${7 - n} toque${7 - n > 1 ? 's' : ''}...`);
      return;
    }
    setToquesVersao(0);
    await definirAjuste(db, 'testador', testador ? '0' : '1');
    recarregarConquistas();
    mostrarToast(testador ? 'Modo testador desligado' : 'Modo testador ligado: todos os prêmios liberados');
  }

  useFocusEffect(
    useCallback(() => {
      (async () => {
        const n = async (sql: string) => (await db.getFirstAsync<{ n: number }>(sql))?.n ?? 0;
        setNumeros({
          transacoes: await n('SELECT COUNT(*) AS n FROM transacoes'),
          contas: await n('SELECT COUNT(*) AS n FROM contas WHERE ativa = 1'),
          limites: await n('SELECT COUNT(*) AS n FROM orcamentos'),
        });
        const aj = await obterAjustes(db);
        setLembreteDiario(aj.lembreteDiario === '1');
        setAvisoVencimentos(aj.avisoVencimentos === '1');
        setTratamento(lerTratamento(aj.tratamento));
        setAvisoRetro(aj.avisoRetrospectiva !== '0');
      })();
    }, [db]),
  );

  async function exportarCSV() {
    const itens = await todasTransacoes(db);
    if (itens.length === 0) return avisar('Nada para exportar', 'Você ainda não tem transações.');
    // aspas escapadas para o CSV não quebrar com comentários que tenham ; ou "
    const campo = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const linhas = [
      'data;tipo;categoria;servico;conta;valor;comentario',
      ...itens.map((t) =>
        [t.data, t.tipo, campo(t.categoria_nome), campo(t.servico_nome ?? ''), campo(t.conta_nome ?? ''), (t.valor_centavos / 100).toFixed(2).replace('.', ','), campo(t.comentario ?? '')].join(';'),
      ),
    ];
    await Share.share({ title: 'despesas.csv', message: linhas.join('\n') });
  }

  async function trocarFoto() {
    const escolher = async () => {
      try {
        const uri = await escolherFotoPerfil(foto);
        if (uri) {
          setFoto(uri);
          mostrarToast('Foto atualizada');
        }
      } catch {
        mostrarToast('Não foi possível abrir a galeria', 'erro');
      }
    };
    if (!foto) return escolher();
    avisar('Foto de perfil', undefined, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover foto',
        style: 'destructive',
        onPress: () => {
          apagarFotoPerfil(foto);
          setFoto(null);
        },
      },
      { text: 'Escolher outra', onPress: escolher },
    ]);
  }

  async function alternarBloqueio(ligar: boolean) {
    if (ligar && !(await biometriaDisponivel())) {
      mostrarToast('Cadastre digital ou senha no celular primeiro', 'erro');
      return;
    }
    // pede a digital também para desligar, assim ninguém tira o bloqueio sem ser você
    if (!(await autenticar(ligar ? 'Confirme para ativar o bloqueio' : 'Confirme para desativar o bloqueio'))) return;
    setBloqueio(ligar);
    mostrarToast(ligar ? 'Bloqueio ativado' : 'Bloqueio desativado');
  }

  async function alternarAviso(chave: 'lembreteDiario' | 'avisoVencimentos' | 'avisoRetrospectiva', ligar: boolean) {
    if (ligar && !(await pedirPermissao())) {
      mostrarToast('Permita as notificações nas configurações do celular', 'erro');
      return;
    }
    await definirAjuste(db, chave, ligar ? '1' : '0');
    if (chave === 'lembreteDiario') setLembreteDiario(ligar);
    else if (chave === 'avisoRetrospectiva') setAvisoRetro(ligar);
    else setAvisoVencimentos(ligar);
    await reagendarAvisos(db);
    if (ligar) mostrarToast(chave === 'lembreteDiario' ? 'Lembrete às 21h ativado' : 'Avisos de vencimento ativados');
  }

  /** Sair só desliga você do app: os lançamentos continuam neste celular para quando voltar. */
  async function sair() {
    setFolha(null);
    await encerrarSessao(db);
    router.replace('/');
  }

  async function apagarTudo() {
    setFolha(null);
    // com bloqueio ligado, confirma que é você antes de apagar
    if (bloqueio && !(await autenticar('Confirme para apagar seus dados'))) return;
    await removerEventosDaAgenda(db).catch(() => {});
    await apagarDados(db);
    // o que fica fora do banco também vai embora: fila de notificações, PINs e registro de acessos
    if (!disfarce) {
      LeitorNotificacoes?.limpar();
      await removerPin('app');
      await limparAcessos();
      await zerarTrava();
    }
    apagarFotoPerfil(foto);
    setFoto(null);
    setBloqueio(false);
    setOcultarValores(false);
    setNome('');
    router.replace('/boas-vindas');
  }

  function salvarNome() {
    setEditandoNome(false);
    const n = nomeLocal.trim();
    if (n && n !== nome) {
      setNome(n);
      mostrarToast('Nome atualizado');
    } else setNomeLocal(nome);
  }

  const fundoEscolhido = obterFundo(fundoInicio);

  // cada número leva para a sua tela
  const estatistica = (valor: number, rotulo: string, icone: string, i: number, abrir: () => void) => (
    <Animated.View key={rotulo} entering={FadeInDown.delay(200 + i * 70).duration(320)} style={{ flex: 1 }}>
      <Tocavel vibrar escala={0.96} onPress={abrir} accessibilityLabel={`Abrir ${rotulo}`} style={{ backgroundColor: c.card, borderRadius: raio.lg, padding: espaco.md }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Icone nome={icone} size={22} color={c.destaque} />
          <Icone nome="arrow-top-right" size={16} color={c.textoSec} />
        </View>
        <Texto variante="titulo" style={{ marginTop: espaco.sm }}>
          {valor}
        </Texto>
        <Texto variante="rotulo">{rotulo}</Texto>
      </Tocavel>
    </Animated.View>
  );

  return (
    <ScrollView contentContainerStyle={{ padding: espaco.md, paddingTop: insets.top + espaco.sm, paddingBottom: 60 }} showsVerticalScrollIndicator={false}>
      {/* mesmo fundo escolhido para a tela inicial, atrás da foto */}
      {fundoEscolhido?.cores && (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 520 }}>
          <FundoGradiente fundo={fundoEscolhido} opacidade={escuro ? 0.85 : 0.5} />
          <LinearGradient colors={['transparent', c.fundo]} locations={[0.1, 0.92]} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
        </View>
      )}
      <BotaoCirculo icone="chevron-left" rotulo="Voltar" onPress={() => router.back()} />

      {/* Perfil */}
      <View style={{ alignItems: 'center', marginTop: espaco.md }}>
        <Animated.View entering={FadeIn.duration(320)}>
          <Tocavel vibrar escala={0.95} onPress={trocarFoto} accessibilityLabel="Trocar foto de perfil">
            {foto ? (
              <Avatar tamanho={120} borda={3} />
            ) : (
              <LinearGradient
                colors={[c.destaque, c.primaria, c.primariaEscura]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{ width: 120, height: 120, borderRadius: 60, alignItems: 'center', justifyContent: 'center' }}
              >
                <Texto variante="destaque" cor={c.sobreDestaque} style={{ fontSize: 50 }}>
                  {nome.charAt(0).toUpperCase()}
                </Texto>
              </LinearGradient>
            )}
            <View style={{ position: 'absolute', right: 2, bottom: 2, width: 36, height: 36, borderRadius: 18, backgroundColor: c.card, borderWidth: 2, borderColor: c.fundo, alignItems: 'center', justifyContent: 'center' }}>
              <Icone nome="camera-outline" size={18} color={c.texto} />
            </View>
          </Tocavel>
        </Animated.View>
        <Tocavel onPress={() => setEditandoNome(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: espaco.md }}>
          {editandoNome ? (
            <TextInput
              value={nomeLocal}
              onChangeText={setNomeLocal}
              onEndEditing={salvarNome}
              autoFocus
              maxLength={24}
              style={{ fontFamily: fonte.extra, fontSize: 28, color: c.texto, textAlign: 'center', minWidth: 160, padding: 0 }}
            />
          ) : (
            <>
              <Texto variante="titulo" style={{ fontSize: 28 }}>
                {nome}
              </Texto>
              <Icone nome="pencil-outline" size={18} color={c.textoSec} />
            </>
          )}
        </Tocavel>
      </View>

      <View style={{ flexDirection: 'row', gap: 10, marginTop: espaco.lg }}>
        {estatistica(numeros.transacoes, 'Transações', 'swap-horizontal', 0, () => router.navigate('/transacoes'))}
        {estatistica(numeros.contas, 'Contas', 'wallet-outline', 1, () => router.push('/contas'))}
        {estatistica(numeros.limites, 'Limites', 'bullseye-arrow', 2, () => router.push('/limites'))}
      </View>

      <Secao titulo="Aparência" />
      <View style={{ backgroundColor: c.card, borderRadius: raio.lg, padding: espaco.md, marginBottom: 10 }}>
        <Segmentado<PreferenciaTema>
          opcoes={[
            { valor: 'escuro', rotulo: 'Escuro' },
            { valor: 'claro', rotulo: 'Claro' },
            { valor: 'sistema', rotulo: 'Automático' },
          ]}
          valor={preferencia}
          onChange={setPreferencia}
          fundo={c.fundo}
          corAtiva={c.cardElevado}
        />
      </View>
      <View style={{ backgroundColor: c.card, borderRadius: raio.lg, padding: espaco.md, marginBottom: 10 }}>
        <Texto variante="forte" style={{ marginBottom: espaco.sm }}>
          Cor de destaque
        </Texto>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
          {(Object.keys(ACENTOS) as Acento[]).map((id) => {
            const ativo = id === acento;
            const a = ACENTOS[id];
            const amostra = (escuro ? a.escuro : a.claro)?.destaque ?? c.destaque;
            const cor = id === 'limao' ? '#C6F24E' : amostra;
            const livre = liberado('acento', id);
            return (
              <Tocavel key={id} onPress={() => (livre ? setAcento(id) : bloqueado('acento', id))} style={{ alignItems: 'center', gap: 6, opacity: livre ? 1 : 0.5 }} accessibilityLabel={`Cor ${a.nome}`}>
                <View style={{ padding: 3, borderRadius: 26, borderWidth: 2, borderColor: ativo ? c.texto : 'transparent' }}>
                  <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: cor, borderWidth: 1, borderColor: c.borda, alignItems: 'center', justifyContent: 'center' }}>
                    {ativo && <Icone nome="check" size={20} color={id === 'limao' ? '#0E1A15' : (escuro ? a.escuro : a.claro)?.sobreDestaque ?? '#fff'} />}
                    {!livre && <Icone nome="lock" size={18} color="#fff" />}
                  </View>
                </View>
                <Texto variante="legenda" cor={ativo ? c.texto : c.textoSec} style={{ fontFamily: ativo ? fonte.negrito : fonte.medio }}>
                  {a.nome}
                </Texto>
              </Tocavel>
            );
          })}
        </ScrollView>
      </View>
      <View style={{ backgroundColor: c.card, borderRadius: raio.lg, padding: espaco.md, marginBottom: 10 }}>
        <Texto variante="forte" style={{ marginBottom: espaco.sm }}>
          Fundo da tela inicial
        </Texto>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
          {FUNDOS.map((f) => {
            const ativo = f.id === fundoInicio;
            const livre = liberado('fundo', f.id);
            return (
              <Tocavel key={f.id} onPress={() => (livre ? setFundoInicio(f.id) : bloqueado('fundo', f.id))} style={{ alignItems: 'center', gap: 6, opacity: livre ? 1 : 0.5 }}>
                <View style={{ padding: 3, borderRadius: 22, borderWidth: 2, borderColor: ativo ? c.destaque : 'transparent' }}>
                  {f.cores ? (
                    <LinearGradient colors={f.cores as [string, string, ...string[]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 58, height: 58, borderRadius: 18 }} />
                  ) : (
                    <View style={{ width: 58, height: 58, borderRadius: 18, backgroundColor: '#09090B', borderWidth: 1, borderColor: c.borda }} />
                  )}
                </View>
                {(f.animado || !livre) && (
                  <View style={{ position: 'absolute', top: 0, right: 0, backgroundColor: c.texto, borderRadius: 10, padding: 3 }}>
                    <Icone nome={livre ? 'motion-play-outline' : 'lock'} size={12} color={c.fundo} />
                  </View>
                )}
                <Texto variante="legenda" cor={ativo ? c.texto : c.textoSec} style={{ fontFamily: ativo ? fonte.negrito : fonte.medio }}>
                  {f.nome}
                </Texto>
              </Tocavel>
            );
          })}
        </ScrollView>
      </View>
      <View style={{ backgroundColor: c.card, borderRadius: raio.lg, padding: espaco.md, marginBottom: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: espaco.sm }}>
          <Texto variante="forte">Moldura da foto</Texto>
          <Tocavel onPress={() => router.push('/conquistas')} hitSlop={8}>
            <Texto variante="legenda" cor={c.primaria} style={{ fontFamily: fonte.negrito }}>
              Conquistas
            </Texto>
          </Tocavel>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
          {MOLDURAS.map((m) => {
            const ativo = m.id === moldura;
            const livre = liberado('moldura', m.id);
            return (
              <Tocavel key={m.id} onPress={() => (livre ? setMoldura(m.id) : bloqueado('moldura', m.id))} style={{ alignItems: 'center', gap: 6, opacity: livre ? 1 : 0.45 }} accessibilityLabel={`Moldura ${m.nome}`}>
                <View style={{ padding: 2, borderRadius: 40, borderWidth: 2, borderColor: ativo ? c.destaque : 'transparent' }}>
                  <Avatar tamanho={50} moldura={m.id} />
                  {!livre && (
                    <View style={{ position: 'absolute', top: 0, right: 0, backgroundColor: c.texto, borderRadius: 10, padding: 3 }}>
                      <Icone nome="lock" size={12} color={c.fundo} />
                    </View>
                  )}
                </View>
                <Texto variante="legenda" cor={ativo ? c.texto : c.textoSec} style={{ fontFamily: ativo ? fonte.negrito : fonte.medio }}>
                  {m.nome}
                </Texto>
              </Tocavel>
            );
          })}
        </ScrollView>
      </View>
      <Opcao icone="trophy-outline" texto="Conquistas" detalhe="Molduras, fundos e cores que você ganha cuidando do dinheiro" onPress={() => router.push('/conquistas')} />
      <Opcao
        icone={ocultarValores ? 'eye-off-outline' : 'eye-outline'}
        texto="Ocultar valores"
        direita={<Switch value={ocultarValores} onValueChange={setOcultarValores} trackColor={{ true: c.primaria, false: c.borda }} thumbColor="#fff" />}
      />

      <Secao titulo="Permissões" />
      <Opcao icone="shield-check-outline" texto="Permissões do app" detalhe="Notificações, leitura dos bancos, bateria, agenda e fotos" onPress={() => router.push('/permissoes')} />

      <Secao titulo="Lembretes" />
      <Opcao
        icone="bell-ring-outline"
        texto="Lembrete diário"
        detalhe="Às 21h: registrou seus gastos de hoje?"
        direita={<Switch value={lembreteDiario} onValueChange={(v) => alternarAviso('lembreteDiario', v)} trackColor={{ true: c.primaria, false: c.borda }} thumbColor="#fff" />}
      />
      <Opcao
        icone="calendar-clock"
        texto="Avisos de vencimento"
        detalhe="Na véspera dos gastos fixos e das faturas"
        direita={<Switch value={avisoVencimentos} onValueChange={(v) => alternarAviso('avisoVencimentos', v)} trackColor={{ true: c.primaria, false: c.borda }} thumbColor="#fff" />}
      />

      <Opcao
        icone="movie-open-outline"
        texto="Retrospectivas"
        detalhe="Aviso no dia 1º (o mês que passou) e em 20/dez (o ano)"
        direita={<Switch value={avisoRetro} onValueChange={(v) => alternarAviso('avisoRetrospectiva', v)} trackColor={{ true: c.primaria, false: c.borda }} thumbColor="#fff" />}
      />
      <View style={{ backgroundColor: c.card, borderRadius: raio.lg, padding: espaco.md, marginBottom: espaco.sm }}>
        <Texto variante="forte" style={{ marginBottom: 4 }}>
          Nas notificações, te chamo de
        </Texto>
        <Texto variante="legenda" style={{ marginBottom: espaco.sm }}>
          Ex.: &quot;E aí, {tratamento === 'neutro' ? nome.split(' ')[0] || 'você' : tratamento}! 💸 Sua compra foi registrada...&quot;
        </Texto>
        <Segmentado<Tratamento>
          opcoes={OPCOES_TRATAMENTO.map((o) => ({ ...o, rotulo: o.valor === 'neutro' ? 'Pelo nome' : o.rotulo }))}
          valor={tratamento}
          onChange={async (t) => {
            setTratamento(t);
            await definirAjuste(db, 'tratamento', t);
          }}
          fundo={c.fundo}
          corAtiva={c.cardElevado}
        />
      </View>

      <Secao titulo="Segurança" />
      <Opcao
        icone="fingerprint"
        texto="Bloquear com digital"
        detalhe="Pede digital, rosto ou senha ao abrir o app"
        direita={<Switch value={bloqueio} onValueChange={alternarBloqueio} trackColor={{ true: c.primaria, false: c.borda }} thumbColor="#fff" />}
      />

      <Opcao icone="shield-key-outline" texto="PIN, disfarce e acessos" detalhe="PIN do app, PIN de disfarce e registro de desbloqueios" onPress={() => router.push('/seguranca')} />
      <Opcao
        icone="cellphone-screenshot"
        texto="Bloquear prints da tela"
        detalhe="Também esconde o app na tela de recentes"
        direita={<Switch value={bloquearPrints} onValueChange={setBloquearPrints} trackColor={{ true: c.primaria, false: c.borda }} thumbColor="#fff" />}
      />
      <Opcao
        icone={bancoEstaCifrado() ? 'database-lock-outline' : 'database-alert-outline'}
        texto={bancoEstaCifrado() ? 'Banco de dados cifrado' : 'Banco sem criptografia'}
        detalhe={bancoEstaCifrado() ? 'SQLCipher (AES-256), chave no Android Keystore' : 'No Expo Go não há SQLCipher. No APK fica cifrado.'}
        direita={<Icone nome={bancoEstaCifrado() ? 'check-decagram' : 'information-outline'} size={22} color={bancoEstaCifrado() ? c.renda : c.alerta} />}
      />

      <Secao titulo="Organização" />
      <Opcao icone="shape-outline" texto="Categorias" onPress={() => router.push('/categorias')} />
      <Opcao icone="wallet-outline" texto="Contas e cartões" onPress={() => router.push('/contas')} />
      <Opcao icone="account-cash-outline" texto="Quem me deve" onPress={() => router.push('/dividas')} />
      <Opcao icone="bell-ring-outline" texto="Compras dos bancos" detalhe="Lança sozinho o que o Nubank e outros avisam" onPress={() => router.push('/leitor')} />
      <Opcao icone="home-heart" texto="Modo casal" detalhe="Gastos da casa divididos, sem servidor" onPress={() => router.push('/casal')} />
      <Opcao icone="flag-checkered" texto="Desafios da semana" onPress={() => router.push('/desafios')} />
      <Opcao icone="cart-outline" texto="Lista de compras" detalhe="Ligada ao limite do Mercado" onPress={() => router.push('/lista-compras')} />
      <Opcao icone="repeat" texto="Assinaturas" detalhe="Gastos que se repetem todo mês" onPress={() => router.push('/assinaturas')} />
      <Opcao icone="airplane" texto="Viagens e eventos" detalhe="Orçamento, datas e quanto custou" onPress={() => router.push('/eventos')} />
      <Opcao icone="bullseye-arrow" texto="Limites por categoria" onPress={() => router.push('/limites')} />
      <Opcao icone="piggy-bank-outline" texto="Caixinhas" onPress={() => router.push('/caixinhas')} />
      <Opcao icone="calendar-refresh-outline" texto="Gastos fixos" onPress={() => router.push('/fixos')} />
      <Opcao icone="chart-bubble" texto="Relatório do mês" detalhe="Bolhas, calendário de gastos e exportar" onPress={() => router.push('/relatorio')} />

      <Secao titulo="Dados" />
      <Opcao icone="party-popper" texto={`Retrospectiva ${new Date().getFullYear()}`} detalhe="Seu ano em slides" onPress={() => router.push('/retrospectiva')} />
      <Opcao
        icone="movie-open-outline"
        texto="Retrospectiva do mês passado"
        detalhe="O mês que acabou em slides"
        onPress={() => {
          const d = new Date();
          d.setDate(1);
          d.setMonth(d.getMonth() - 1);
          router.push({ pathname: '/retrospectiva', params: { mes: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` } });
        }}
      />
      <Opcao icone="database-lock-outline" texto="Backup criptografado" detalhe="Salvar ou restaurar com senha" onPress={() => router.push('/backup')} />
      <Opcao icone="file-delimited-outline" texto="Exportar planilha" detalhe="CSV para Excel ou Google Planilhas" onPress={exportarCSV} />
      <Opcao icone="shield-check-outline" texto="Privacidade" detalhe="Seus dados ficam só neste celular e fora do backup automático do Android" />

      <View style={{ marginTop: espaco.lg }}>
        <Opcao icone="logout" texto="Sair" detalhe="Seus lançamentos continuam guardados aqui" perigo onPress={() => setFolha('sair')} />
      </View>
      <Tocavel onPress={() => setFolha('apagar')} style={{ alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 16, marginTop: espaco.sm }}>
        <Texto variante="legenda" cor={c.despesa}>
          Apagar todos os dados deste celular
        </Texto>
      </Tocavel>

      <Tocavel onPress={tocarVersao} style={{ alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 16 }}>
        <Texto variante="legenda" style={{ textAlign: 'center' }}>
          Merreca · v{Constants.expoConfig?.version ?? ''}
          {testador ? ' · testador' : ''}
        </Texto>
      </Tocavel>

      <Folha
        visivel={folha === 'sair'}
        onFechar={() => setFolha(null)}
        icone="logout"
        topo={<Avatar tamanho={72} />}
        titulo={nome ? `Até logo, ${nome.split(' ')[0]}!` : 'Sair do Merreca?'}
        texto={bloqueio ? 'Seus lançamentos continuam guardados. Para voltar, entre com sua digital ou PIN.' : 'Seus lançamentos continuam guardados. Dica: ligue o bloqueio em Segurança para entrar com digital ou PIN.'}
        principal={{ texto: 'Sair', icone: 'logout', onPress: sair }}
        secundaria={{ texto: 'Ficar', onPress: () => setFolha(null) }}
      />
      <Folha
        visivel={folha === 'apagar'}
        onFechar={() => setFolha(null)}
        icone="trash-can-outline"
        cor={c.despesa}
        titulo="Apagar tudo?"
        texto="Transações, contas, limites, agenda, PIN e foto saem deste celular. Não dá para desfazer: faça um backup antes, se quiser guardar."
        principal={{ texto: 'Apagar tudo', icone: 'trash-can-outline', perigo: true, onPress: apagarTudo }}
        secundaria={{ texto: 'Cancelar', onPress: () => setFolha(null) }}
      />
    </ScrollView>
  );
}
