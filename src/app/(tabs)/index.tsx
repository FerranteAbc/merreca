import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GraficoRosca } from '../../components/GraficoRosca';
import { ItemTransacao } from '../../components/ItemTransacao';
import { SeletorMes } from '../../components/SeletorMes';
import { Texto } from '../../components/Texto';
import { Tocavel } from '../../components/Tocavel';
import { ValorAnimado } from '../../components/ValorAnimado';
import { BarraProgresso, BotaoCirculo, Card, corDoUso, ESPACO_MENU, EstadoVazio, Icone, IconeCirculo, TituloSecao } from '../../components/ui';
import {
  listarContas,
  listarOrcamentos,
  maiorGastoDoMes,
  resumoDoMes,
  ultimasTransacoes,
  type Conta,
  type Orcamento,
  type ResumoMes,
  type Transacao,
} from '../../db/banco';
import { espaco, fonte, raio, sombraSuave, useDinheiro, useTema } from '../../tema';
import { totalAReceber, type Vencimento } from '../../db/extras';
import { itensDaAgenda } from '../../db/agenda';
import { destaquesDaHome, type Destaque } from '../../db/destaques';
import { obterFundo } from '../../tema/fundos';
import { FundoGradiente } from '../../components/FundoGradiente';
import { Avatar } from '../../components/Avatar';
import { BordaViva } from '../../components/BordaViva';
import { AnelNota } from '../../components/AnelNota';
import { dataISO, deslocarMes, mesAtual } from '../../utils/formato';
import { useFocoEDados } from '../../utils/recarregar';
import { corDaFaixa, evolucaoComNotas, ROTULO_FAIXA, type Nota } from '../../db/evolucao';
import { contarNaoLidos } from '../../db/alertas';
import { useModo } from '../../seguranca/modo';

const VAZIO: ResumoMes = { renda: 0, despesa: 0, porCategoria: [] };

function saudacao() {
  const h = new Date().getHours();
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

export default function TelaInicio() {
  const db = useSQLiteContext();
  const { c, escuro, nome, ocultarValores, setOcultarValores, fundoInicio } = useTema();
  const fundo = obterFundo(fundoInicio);
  const coresFundo = fundo?.cores ?? null;
  const dinheiro = useDinheiro();
  const insets = useSafeAreaInsets();
  const [anoMes, setAnoMes] = useState(mesAtual());
  const [resumo, setResumo] = useState<ResumoMes>(VAZIO);
  const [anterior, setAnterior] = useState<ResumoMes>(VAZIO);
  const [contas, setContas] = useState<Conta[]>([]);
  const [alertas, setAlertas] = useState<Orcamento[]>([]);
  const [ultimas, setUltimas] = useState<Transacao[]>([]);
  const [maior, setMaior] = useState<Transacao | null>(null);
  const [vencimentos, setVencimentos] = useState<Vencimento[]>([]);
  const [aReceber, setAReceber] = useState(0);
  const [notas, setNotas] = useState<{ mes: string; nota: Nota }[]>([]);
  const [naoLidos, setNaoLidos] = useState(0);
  const [paraVoce, setParaVoce] = useState<Destaque[]>([]);
  const { disfarce } = useModo();

  useFocoEDados(
    useCallback(() => {
      (async () => {
        setResumo(await resumoDoMes(db, anoMes));
        setAnterior(await resumoDoMes(db, deslocarMes(anoMes, -1)));
        setContas(await listarContas(db));
        const orc = await listarOrcamentos(db, anoMes);
        setAlertas(orc.filter((o) => o.gasto_centavos >= o.limite_centavos * 0.8));
        setUltimas(await ultimasTransacoes(db, 5));
        setMaior(await maiorGastoDoMes(db, anoMes));
        // fixos, faturas e boletos da Agenda que vencem nos próximos 7 dias (de hoje em diante)
        const hj = new Date();
        const ate = new Date(hj.getFullYear(), hj.getMonth(), hj.getDate() + 7);
        const prox = (await itensDaAgenda(db, dataISO(hj), dataISO(ate))).filter((x) => !x.pago && x.valor !== null && x.tipo !== 'viagem');
        setVencimentos(prox.map((x) => ({ titulo: x.titulo, valor: x.valor ?? 0, data: x.data, icone: x.icone, cor: x.cor, tipo: x.tipo === 'fatura' ? 'fatura' : 'fixo' })));
        setAReceber(await totalAReceber(db));
        setNotas(await evolucaoComNotas(db, 6));
        setNaoLidos(await contarNaoLidos(db, { disfarce }));
        setParaVoce(await destaquesDaHome(db, disfarce));
      })();
    }, [db, anoMes, disfarce]),
  );

  // cartão de crédito não entra no saldo: ele aparece como fatura
  const saldoGeral = contas.filter((x) => x.tipo !== 'cartao').reduce((s, x) => s + x.saldo_centavos, 0);
  const balanco = resumo.renda - resumo.despesa;
  const variacao = anterior.despesa > 0 ? (resumo.despesa - anterior.despesa) / anterior.despesa : null;
  const top = resumo.porCategoria.slice(0, 5);

  // Resumo inteligente: média por dia e previsão até o fim do mês
  const [ano, mes] = anoMes.split('-').map(Number);
  const diasNoMes = new Date(ano, mes, 0).getDate();
  const ehMesAtual = anoMes === mesAtual();
  const diasPassados = ehMesAtual ? new Date().getDate() : diasNoMes;
  const mediaDia = Math.round(resumo.despesa / diasPassados);
  const previsao = mediaDia * diasNoMes;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.fundo }}
      contentContainerStyle={{ padding: espaco.md, paddingTop: 0, paddingBottom: ESPACO_MENU }}
      showsVerticalScrollIndicator={false}
    >
      {/* Fundo colorido escolhido em Ajustes (some no "Preto") */}
      {coresFundo && (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 440 }}>
          <FundoGradiente fundo={fundo!} opacidade={escuro ? 0.85 : 0.5} />
          <LinearGradient colors={['transparent', c.fundo]} locations={[0.1, 0.92]} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
        </View>
      )}

      {/* Topo: avatar (abre ajustes) e olho (oculta valores) */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: insets.top + espaco.sm }}>
        <Tocavel vibrar escala={0.9} onPress={() => router.push('/mais')} accessibilityLabel="Ajustes e perfil">
          <Avatar tamanho={52} />
        </Tocavel>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View>
            <BotaoCirculo icone={naoLidos ? 'bell-badge-outline' : 'bell-outline'} rotulo="Notificações" onPress={() => router.push('/notificacoes')} />
            {naoLidos > 0 && (
              <Animated.View
                entering={FadeIn.duration(250)}
                pointerEvents="none"
                style={{ position: 'absolute', top: -2, right: -2, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: c.despesa, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: c.fundo }}
              >
                <Texto variante="legenda" cor="#fff" style={{ fontFamily: fonte.negrito, fontSize: 11, lineHeight: 14 }}>
                  {naoLidos > 9 ? '9+' : naoLidos}
                </Texto>
              </Animated.View>
            )}
          </View>
          <BotaoCirculo
            icone={ocultarValores ? 'eye-off-outline' : 'eye-outline'}
            rotulo={ocultarValores ? 'Mostrar valores' : 'Ocultar valores'}
            onPress={() => setOcultarValores(!ocultarValores)}
          />
        </View>
      </View>

      {/* Saudação grande */}
      <Animated.View entering={FadeInDown.delay(80).duration(320)} style={{ marginTop: coresFundo ? 64 : 36, marginBottom: espaco.lg }}>
        <Texto variante="rotulo" style={{ fontSize: 16 }}>
          {saudacao()},
        </Texto>
        <Texto variante="destaque" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 40, lineHeight: 46, letterSpacing: -1.2 }}>
          {nome.split(' ')[0]} 👋
        </Texto>
      </Animated.View>

      {/* Cartão do saldo */}
      <Animated.View entering={FadeInDown.delay(160).duration(320)} style={{ paddingBottom: 18 }}>
        {/* cartões "empilhados" atrás, como uma carteira */}
        <View pointerEvents="none" style={{ position: 'absolute', left: 24, right: 24, bottom: 0, height: 60, borderRadius: raio.lg + 4, backgroundColor: c.destaque, opacity: 0.18 }} />
        <View pointerEvents="none" style={{ position: 'absolute', left: 12, right: 12, bottom: 9, height: 60, borderRadius: raio.lg + 4, backgroundColor: c.destaque, opacity: 0.32 }} />
        <BordaViva cores={[c.destaque, 'transparent', 'transparent', c.primaria, 'transparent', 'transparent', c.destaque]} raio={raio.lg + 4} espessura={2} fundo={c.card} style={sombraSuave(c)}>
        <Tocavel
          escala={0.98}
          onPress={() => router.push('/contas')}
          style={{ padding: espaco.lg }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Texto variante="rotulo">Saldo geral</Texto>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
              <Texto variante="legenda">
                {contas.length} {contas.length === 1 ? 'conta' : 'contas'}
              </Texto>
              <Icone nome="chevron-right" size={16} color={c.textoSec} />
            </View>
          </View>
          <ValorAnimado centavos={saldoGeral} style={{ marginTop: 6, fontSize: 38 }} />

          <View style={{ flexDirection: 'row', gap: espaco.sm, marginTop: espaco.md }}>
            {[
              { rotulo: 'Entrou', valor: resumo.renda, icone: 'arrow-bottom-left', cor: c.renda },
              { rotulo: 'Saiu', valor: resumo.despesa, icone: 'arrow-top-right', cor: c.despesa },
            ].map((x) => (
              <View key={x.rotulo} style={{ flex: 1, backgroundColor: c.cardElevado, borderRadius: raio.md, padding: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Icone nome={x.icone} size={14} color={x.cor} />
                  <Texto variante="legenda">{x.rotulo} no mês</Texto>
                </View>
                <ValorAnimado centavos={x.valor} variante="subtitulo" style={{ marginTop: 4 }} />
              </View>
            ))}
          </View>
        </Tocavel>
        </BordaViva>
      </Animated.View>

      {/* atalhos redondos */}
      <Animated.View entering={FadeInDown.delay(220).duration(320)} style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: espaco.md }}>
        {[
          { i: 'calendar-check-outline', t: 'Agenda', r: '/agenda' },
          { i: 'credit-card-outline', t: 'Cartões', r: '/contas' },
          { i: 'chart-line', t: 'Evolução', r: '/evolucao' },
          { i: 'trophy-outline', t: 'Conquistas', r: '/conquistas' },
        ].map((a) => (
          <Tocavel key={a.t} vibrar escala={0.92} onPress={() => router.push(a.r as never)} style={{ alignItems: 'center', gap: 6, width: '24%' }}>
            <View style={{ width: 58, height: 58, borderRadius: 20, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.borda, ...sombraSuave(c) }}>
              <Icone nome={a.i} size={26} color={c.destaque} />
            </View>
            <Texto variante="legenda" cor={c.texto} style={{ fontFamily: fonte.medio }}>
              {a.t}
            </Texto>
          </Tocavel>
        ))}
      </Animated.View>

      {/* Atalhos: a receber e retrospectiva */}
      {(aReceber > 0 || new Date().getMonth() >= 11 || new Date().getMonth() === 0) && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: espaco.md, marginHorizontal: -espaco.md }} contentContainerStyle={{ paddingHorizontal: espaco.md, gap: espaco.sm }}>
          {aReceber > 0 && (
            <Tocavel onPress={() => router.push('/dividas')} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderRadius: raio.total, backgroundColor: c.renda + '22' }}>
              <Icone nome="account-cash-outline" size={18} color={c.renda} />
              <Texto variante="rotulo" cor={c.renda} style={{ fontFamily: fonte.negrito }}>
                A receber {dinheiro(aReceber)}
              </Texto>
            </Tocavel>
          )}
          {(new Date().getMonth() >= 11 || new Date().getMonth() === 0) && (
            <Tocavel
              onPress={() => router.push({ pathname: '/retrospectiva', params: { ano: String(new Date().getMonth() === 0 ? new Date().getFullYear() - 1 : new Date().getFullYear()) } })}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderRadius: raio.total, backgroundColor: c.destaque }}
            >
              <Icone nome="party-popper" size={18} color={c.sobreDestaque} />
              <Texto variante="rotulo" cor={c.sobreDestaque} style={{ fontFamily: fonte.negrito }}>
                Sua retrospectiva {new Date().getMonth() === 0 ? new Date().getFullYear() - 1 : new Date().getFullYear()}
              </Texto>
            </Tocavel>
          )}
        </ScrollView>
      )}

      {/* Nota do mês: abre a tela de evolução */}
      {notas.length > 0 && (
        <Animated.View entering={FadeInDown.delay(200).duration(320)}>
          <Tocavel escala={0.98} onPress={() => router.push('/evolucao')} style={{ marginTop: espaco.md, backgroundColor: c.card, borderRadius: raio.lg, padding: espaco.md, flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
            {(() => {
              const n = notas[notas.length - 1].nota;
              const cor = corDaFaixa(c, n.faixa);
              const anterior = notas.length > 1 ? notas[notas.length - 2].nota.valor : null;
              return (
                <>
                  <AnelNota valor={n.valor} cor={cor} trilho={c.borda} tamanho={60} />
                  <View style={{ flex: 1 }}>
                    <Texto variante="forte">Sua nota: {ROTULO_FAIXA[n.faixa]}</Texto>
                    <Texto variante="legenda" style={{ marginTop: 2 }}>
                      {anterior === null ? 'Veja sua evolução mês a mês' : n.valor >= anterior ? `Subiu ${n.valor - anterior} pts desde o mês passado` : `Caiu ${anterior - n.valor} pts desde o mês passado`}
                    </Texto>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 28 }}>
                    {notas.map((x) => (
                      <View key={x.mes} style={{ width: 5, height: Math.max(4, (28 * x.nota.valor) / 100), borderRadius: 3, backgroundColor: x === notas[notas.length - 1] ? cor : c.borda }} />
                    ))}
                  </View>
                  <Icone nome="chevron-right" size={18} color={c.textoSec} />
                </>
              );
            })()}
          </Tocavel>
        </Animated.View>
      )}

      {/* Para você: desafio, gasto fora do normal, backup, assinaturas */}
      {paraVoce.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -espaco.md, marginTop: espaco.sm }} contentContainerStyle={{ paddingHorizontal: espaco.md, gap: 10 }}>
          {paraVoce.map((d, i) => (
            <Animated.View key={d.id} entering={FadeInDown.delay(240 + i * 60).duration(300)}>
              <Tocavel vibrar escala={0.96} onPress={() => router.push(d.rota as never)} style={{ width: 210, minHeight: 112, borderRadius: raio.lg, padding: 14, backgroundColor: c.card, borderWidth: 1, borderColor: d.cor + '55', justifyContent: 'space-between', overflow: 'hidden' }}>
                <View pointerEvents="none" style={{ position: 'absolute', right: -14, bottom: -18, transform: [{ rotate: '-14deg' }], opacity: 0.12 }}>
                  <Icone nome={d.icone} size={80} color={d.cor} />
                </View>
                <View style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: d.cor + '26', alignItems: 'center', justifyContent: 'center' }}>
                  <Icone nome={d.icone} size={19} color={d.cor} />
                </View>
                <View style={{ marginTop: 8 }}>
                  <Texto variante="forte" numberOfLines={1}>
                    {d.titulo}
                  </Texto>
                  <Texto variante="legenda" numberOfLines={2} style={{ lineHeight: 16 }}>
                    {d.texto}
                  </Texto>
                </View>
              </Tocavel>
            </Animated.View>
          ))}
        </ScrollView>
      )}

      {/* Próximos vencimentos */}
      {vencimentos.length > 0 && (
        <>
          <TituloSecao texto="Próximos 7 dias" acao={{ rotulo: 'Agenda', onPress: () => router.push('/agenda') }} />
          <Card indice={2} style={{ paddingVertical: 6 }}>
            {vencimentos.map((v, i) => {
              const [a, m, d] = v.data.split('-').map(Number);
              const dias = Math.round((new Date(a, m - 1, d).getTime() - new Date(new Date().toDateString()).getTime()) / 86_400_000);
              return (
                <View key={`${v.titulo}-${v.data}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: c.borda }}>
                  <IconeCirculo icone={v.icone} cor={v.cor} tamanho={36} suave />
                  <View style={{ flex: 1 }}>
                    <Texto variante="forte" numberOfLines={1}>
                      {v.titulo}
                    </Texto>
                    <Texto variante="legenda" cor={dias <= 1 ? c.alerta : c.textoSec}>
                      {dias === 0 ? 'Vence hoje' : dias === 1 ? 'Vence amanhã' : `Em ${dias} dias`}
                    </Texto>
                  </View>
                  <Texto variante="forte">{dinheiro(v.valor)}</Texto>
                </View>
              );
            })}
          </Card>
        </>
      )}

      <SeletorMes anoMes={anoMes} onChange={setAnoMes} />

      {/* Insight do mês */}
      <Card indice={2}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
          <IconeCirculo
            icone={balanco >= 0 ? 'trending-up' : 'trending-down'}
            cor={balanco >= 0 ? c.renda : c.despesa}
            suave
          />
          <View style={{ flex: 1 }}>
            <Texto variante="rotulo">Balanço do mês</Texto>
            <ValorAnimado centavos={balanco} variante="subtitulo" cor={balanco >= 0 ? c.renda : c.despesa} />
          </View>
        </View>
        {variacao !== null && (
          <View style={{ marginTop: espaco.sm, padding: 10, borderRadius: raio.sm, backgroundColor: c.fundo }}>
            <Texto variante="legenda" style={{ lineHeight: 17 }}>
              Você gastou{' '}
              <Texto variante="legenda" cor={variacao > 0 ? c.despesa : c.renda} style={{ fontFamily: fonte.negrito }}>
                {Math.abs(variacao * 100).toFixed(0)}% {variacao >= 0 ? 'a mais' : 'a menos'}
              </Texto>{' '}
              que no mês anterior ({dinheiro(anterior.despesa)}).
            </Texto>
          </View>
        )}
      </Card>

      {/* Resumo inteligente */}
      {resumo.despesa > 0 && (
        <Card indice={3}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: espaco.md }}>
            <Icone nome="creation" size={16} color={c.destaque} />
            <Texto variante="rotulo" style={{ fontFamily: fonte.semi }}>
              Em números
            </Texto>
          </View>
          <View style={{ flexDirection: 'row' }}>
            <View style={{ flex: 1 }}>
              <Texto variante="legenda">Média por dia</Texto>
              <Texto variante="subtitulo" style={{ marginTop: 4 }}>
                {dinheiro(mediaDia)}
              </Texto>
            </View>
            <View style={{ width: 1, backgroundColor: c.borda, marginHorizontal: 12 }} />
            <View style={{ flex: 1 }}>
              <Texto variante="legenda">{ehMesAtual ? 'Previsão do mês' : 'Dias no mês'}</Texto>
              <Texto variante="subtitulo" style={{ marginTop: 4 }} cor={ehMesAtual && previsao > resumo.renda && resumo.renda > 0 ? c.alerta : c.texto}>
                {ehMesAtual ? dinheiro(previsao) : diasNoMes}
              </Texto>
            </View>
          </View>
          {maior && (
            <Tocavel
              escala={0.98}
              onPress={() => router.push({ pathname: '/transacao', params: { id: String(maior.id) } })}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: espaco.md, padding: 12, borderRadius: raio.md, backgroundColor: c.cardElevado }}
            >
              <IconeCirculo icone={maior.categoria_icone} cor={maior.categoria_cor} tamanho={34} suave />
              <View style={{ flex: 1 }}>
                <Texto variante="legenda">Maior gasto do mês</Texto>
                <Texto variante="forte" numberOfLines={1}>
                  {maior.comentario || maior.categoria_nome}
                </Texto>
              </View>
              <Texto variante="forte">{dinheiro(maior.valor_centavos)}</Texto>
            </Tocavel>
          )}
          {ehMesAtual && previsao > resumo.renda && resumo.renda > 0 && (
            <Texto variante="legenda" cor={c.alerta} style={{ marginTop: espaco.sm }}>
              Nesse ritmo, os gastos passam das receitas do mês.
            </Texto>
          )}
        </Card>
      )}

      {/* Alertas de orçamento */}
      {alertas.length > 0 && (
        <>
          <TituloSecao texto="Atenção aos limites" acao={{ rotulo: 'Ver todos', onPress: () => router.push('/orcamentos') }} />
          <Card indice={3}>
            {alertas.map((o, i) => {
              const cor = corDoUso(c, o.gasto_centavos, o.limite_centavos);
              return (
                <View key={o.categoria_id} style={{ marginTop: i ? espaco.md : 0 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                    <IconeCirculo icone={o.icone} cor={o.cor} tamanho={30} suave />
                    <Texto variante="forte" style={{ flex: 1 }}>
                      {o.nome}
                    </Texto>
                    <Texto variante="forte" cor={cor}>
                      {((o.gasto_centavos / o.limite_centavos) * 100).toFixed(0)}%
                    </Texto>
                  </View>
                  <BarraProgresso valor={o.gasto_centavos} maximo={o.limite_centavos} cor={cor} />
                </View>
              );
            })}
          </Card>
        </>
      )}

      {/* Gastos por categoria */}
      <TituloSecao texto="Para onde foi o dinheiro" acao={{ rotulo: 'Relatório', onPress: () => router.push('/relatorio') }} />
      <Card indice={4}>
        {resumo.porCategoria.length === 0 ? (
          <EstadoVazio icone="chart-donut" titulo="Sem gastos neste mês" texto="Toque no + para registrar o primeiro." />
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <GraficoRosca fatias={resumo.porCategoria.map((x) => ({ valor: x.total, cor: x.cor }))} total={resumo.despesa} tamanho={150} />
            <View style={{ flex: 1, marginLeft: espaco.md, gap: 8 }}>
              {top.map((x) => (
                <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: x.cor, marginRight: 8 }} />
                  <Texto variante="rotulo" cor={c.texto} style={{ flex: 1 }} numberOfLines={1}>
                    {x.nome}
                  </Texto>
                  <Texto variante="legenda" style={{ fontFamily: fonte.semi }}>
                    {((x.total / resumo.despesa) * 100).toFixed(0)}%
                  </Texto>
                </View>
              ))}
              {resumo.porCategoria.length > 5 && <Texto variante="legenda">+ {resumo.porCategoria.length - 5} categorias</Texto>}
            </View>
          </View>
        )}
      </Card>

      {/* Contas em carrossel */}
      <TituloSecao texto="Minhas contas" acao={{ rotulo: 'Gerenciar', onPress: () => router.push('/contas') }} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -espaco.md }} contentContainerStyle={{ paddingHorizontal: espaco.md, gap: espaco.sm }}>
        {contas.map((x, i) => (
          <Animated.View key={x.id} entering={FadeInDown.delay(300 + i * 70).duration(320)}>
            <Tocavel
              onPress={() => router.push({ pathname: x.tipo === 'cartao' ? '/cartao' : '/conta', params: { id: String(x.id) } })}
              style={{ width: 150, backgroundColor: c.card, borderRadius: raio.md + 4, padding: espaco.md, marginBottom: 4, ...sombraSuave(c) }}
            >
              <IconeCirculo icone={x.icone} cor={x.cor} tamanho={36} suave />
              <Texto variante="rotulo" style={{ marginTop: 10 }} numberOfLines={1}>
                {x.nome}
                {x.tipo === 'cartao' ? ' · usado' : ''}
              </Texto>
              <Texto variante="forte" cor={x.saldo_centavos < 0 ? c.despesa : c.texto} numberOfLines={1} adjustsFontSizeToFit>
                {dinheiro(x.saldo_centavos)}
              </Texto>
            </Tocavel>
          </Animated.View>
        ))}
      </ScrollView>

      {/* Últimas transações */}
      <TituloSecao texto="Últimas transações" acao={{ rotulo: 'Ver extrato', onPress: () => router.push('/transacoes') }} />
      <Card indice={5} style={{ paddingVertical: 6 }}>
        {ultimas.length === 0 ? (
          <EstadoVazio icone="receipt-text-outline" titulo="Nada por aqui ainda" />
        ) : (
          ultimas.map((t) => <ItemTransacao key={t.id} t={t} />)
        )}
      </Card>
    </ScrollView>
  );
}
