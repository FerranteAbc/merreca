import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AreaTeclado } from '../components/AreaTeclado';
import { GraficoLinha } from '../components/GraficoLinha';
import { Texto } from '../components/Texto';
import { Tocavel } from '../components/Tocavel';
import { BotaoCirculo, Card, Icone, Segmentado, TituloSecao } from '../components/ui';
import { espaco, fonte, raio, useTema } from '../tema';
import { formatarReais } from '../utils/formato';
import { aporteParaMeta, aVistaOuParcelado, financiamento, mesesParaMeta, valorFuturo } from '../utils/simuladores';

import { comTransicao } from '../components/DepoisDaTransicao';
type Sim = 'investir' | 'meta' | 'financiar' | 'avista';

const SIMS: { id: Sim; titulo: string; icone: string; texto: string }[] = [
  { id: 'investir', titulo: 'Investir', icone: 'chart-line', texto: 'Quanto vira com juros compostos' },
  { id: 'meta', titulo: 'Meta', icone: 'flag-checkered', texto: 'Quanto guardar por mês' },
  { id: 'financiar', titulo: 'Financiar', icone: 'home-city-outline', texto: 'Parcelas e juros (Price ou SAC)' },
  { id: 'avista', titulo: 'À vista ou parcelado', icone: 'scale-balance', texto: 'Qual compensa mais' },
];

/** "1.234,56" -> centavos; "10,5" -> 10.5. Campo vazio vira 0. */
const centavos = (t: string) => {
  const n = Number(t.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};
const numero = (t: string) => {
  const n = Number(t.replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};
const reais = (c: number) => (c < 0 ? '− ' : '') + formatarReais(Math.abs(c));

function Campo({ rotulo, valor, onChange, prefixo, sufixo }: { rotulo: string; valor: string; onChange: (t: string) => void; prefixo?: string; sufixo?: string }) {
  const { c } = useTema();
  return (
    <View style={{ flex: 1, minWidth: '45%' }}>
      <Texto variante="legenda" style={{ marginBottom: 4 }}>
        {rotulo}
      </Texto>
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.fundo, borderRadius: raio.md, borderWidth: 1, borderColor: c.borda, paddingHorizontal: 12 }}>
        {prefixo && (
          <Texto variante="rotulo" style={{ marginRight: 4 }}>
            {prefixo}
          </Texto>
        )}
        <TextInput
          style={{ flex: 1, paddingVertical: 11, fontSize: 17, fontFamily: fonte.negrito, color: c.texto }}
          value={valor}
          onChangeText={onChange}
          keyboardType="decimal-pad"
          selectTextOnFocus
          maxLength={14}
        />
        {sufixo && <Texto variante="rotulo">{sufixo}</Texto>}
      </View>
    </View>
  );
}

function Resultado({ itens }: { itens: { rotulo: string; valor: string; destaque?: boolean; cor?: string }[] }) {
  const { c } = useTema();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm, marginTop: espaco.md }}>
      {itens.map((x) => (
        <View key={x.rotulo} style={{ flexGrow: 1, minWidth: '45%', padding: 12, borderRadius: raio.md, backgroundColor: x.destaque ? c.destaque : c.cardElevado }}>
          <Texto variante="legenda" cor={x.destaque ? c.sobreDestaque : c.textoSec}>
            {x.rotulo}
          </Texto>
          <Texto variante="subtitulo" cor={x.destaque ? c.sobreDestaque : (x.cor ?? c.texto)} numberOfLines={1} adjustsFontSizeToFit style={{ marginTop: 2 }}>
            {x.valor}
          </Texto>
        </View>
      ))}
    </View>
  );
}

function SimInvestir() {
  const { c } = useTema();
  const [inicial, setInicial] = useState('1000');
  const [mensal, setMensal] = useState('300');
  const [taxa, setTaxa] = useState('10');
  const [anos, setAnos] = useState('5');
  const r = valorFuturo({ inicial: centavos(inicial), mensal: centavos(mensal), taxaAnual: numero(taxa), meses: numero(anos) * 12 });
  // um ponto por ano no gráfico
  const pontos = r.serie.filter((_, i) => i % 12 === 0 || i === r.serie.length - 1);
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
        <Campo rotulo="Começo com" prefixo="R$" valor={inicial} onChange={setInicial} />
        <Campo rotulo="Guardo por mês" prefixo="R$" valor={mensal} onChange={setMensal} />
        <Campo rotulo="Rendimento ao ano" sufixo="%" valor={taxa} onChange={setTaxa} />
        <Campo rotulo="Por quanto tempo" sufixo="anos" valor={anos} onChange={setAnos} />
      </View>
      <Resultado
        itens={[
          { rotulo: `Em ${numero(anos)} ${numero(anos) === 1 ? 'ano' : 'anos'} você terá`, valor: reais(r.final), destaque: true },
          { rotulo: 'Você guardou', valor: reais(r.investido) },
          { rotulo: 'Os juros renderam', valor: reais(r.juros), cor: c.renda },
        ]}
      />
      <View style={{ marginTop: espaco.md }}>
        <GraficoLinha valores={pontos} cor={c.renda} altura={140} />
      </View>
      <Texto variante="legenda" style={{ marginTop: espaco.sm }}>
        Referência: a poupança rende perto de 6% ao ano e o Tesouro Selic acompanha a taxa Selic. É uma simulação: não considera impostos nem taxas.
      </Texto>
    </>
  );
}

function SimMeta() {
  const [meta, setMeta] = useState('10000');
  const [inicial, setInicial] = useState('0');
  const [meses, setMeses] = useState('12');
  const [taxa, setTaxa] = useState('8');
  const aporte = aporteParaMeta({ meta: centavos(meta), inicial: centavos(inicial), taxaAnual: numero(taxa), meses: numero(meses) });
  const semJuros = Math.max(0, Math.ceil((centavos(meta) - centavos(inicial)) / Math.max(1, numero(meses))));
  const metade = mesesParaMeta({ meta: centavos(meta), inicial: centavos(inicial), mensal: Math.round(aporte / 2), taxaAnual: numero(taxa) });
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
        <Campo rotulo="Quero juntar" prefixo="R$" valor={meta} onChange={setMeta} />
        <Campo rotulo="Já tenho" prefixo="R$" valor={inicial} onChange={setInicial} />
        <Campo rotulo="Em quantos meses" sufixo="meses" valor={meses} onChange={setMeses} />
        <Campo rotulo="Rendimento ao ano" sufixo="%" valor={taxa} onChange={setTaxa} />
      </View>
      <Resultado
        itens={[
          { rotulo: 'Guarde por mês', valor: reais(aporte), destaque: true },
          { rotulo: 'Sem render nada seria', valor: reais(semJuros) },
          { rotulo: 'Guardando a metade, chega em', valor: metade === null ? 'mais de 100 anos' : `${metade} meses` },
        ]}
      />
      <Texto variante="legenda" style={{ marginTop: espaco.sm }}>
        Dica: crie uma caixinha com essa meta em Planejar e acompanhe o quanto já guardou.
      </Texto>
    </>
  );
}

function SimFinanciar() {
  const { c } = useTema();
  const [valor, setValor] = useState('80000');
  const [entrada, setEntrada] = useState('20000');
  const [taxa, setTaxa] = useState('1,5');
  const [meses, setMeses] = useState('48');
  const [sistema, setSistema] = useState<'price' | 'sac'>('price');
  const [verTabela, setVerTabela] = useState(false);
  const r = financiamento({ valor: centavos(valor), entrada: centavos(entrada), taxaMensalPct: numero(taxa), meses: numero(meses), sistema });
  const outro = financiamento({ valor: centavos(valor), entrada: centavos(entrada), taxaMensalPct: numero(taxa), meses: numero(meses), sistema: sistema === 'price' ? 'sac' : 'price' });
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
        <Campo rotulo="Valor do bem" prefixo="R$" valor={valor} onChange={setValor} />
        <Campo rotulo="Entrada" prefixo="R$" valor={entrada} onChange={setEntrada} />
        <Campo rotulo="Juros ao mês" sufixo="% a.m." valor={taxa} onChange={setTaxa} />
        <Campo rotulo="Prazo" sufixo="meses" valor={meses} onChange={setMeses} />
      </View>
      <View style={{ marginTop: espaco.md }}>
        <Segmentado<'price' | 'sac'>
          opcoes={[
            { valor: 'price', rotulo: 'Price (parcela fixa)' },
            { valor: 'sac', rotulo: 'SAC (parcela cai)' },
          ]}
          valor={sistema}
          onChange={setSistema}
          fundo={c.fundo}
          corAtiva={c.cardElevado}
        />
      </View>
      <Resultado
        itens={[
          { rotulo: sistema === 'price' ? 'Parcela' : '1ª parcela', valor: reais(r.primeira), destaque: true },
          ...(sistema === 'sac' ? [{ rotulo: 'Última parcela', valor: reais(r.ultima) }] : []),
          { rotulo: 'Total pago (com entrada)', valor: reais(r.totalPago) },
          { rotulo: 'Só de juros', valor: reais(r.juros), cor: c.despesa },
        ]}
      />
      <Texto variante="rotulo" style={{ marginTop: espaco.sm }}>
        No {sistema === 'price' ? 'SAC' : 'Price'} você pagaria {reais(Math.abs(outro.juros - r.juros))} {outro.juros < r.juros ? 'a menos' : 'a mais'} de juros.
      </Texto>
      <Tocavel onPress={() => setVerTabela(!verTabela)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: espaco.md }}>
        <Icone nome={verTabela ? 'chevron-up' : 'chevron-down'} size={20} color={c.primaria} />
        <Texto variante="forte" cor={c.primaria}>
          {verTabela ? 'Esconder parcelas' : 'Ver parcela por parcela'}
        </Texto>
      </Tocavel>
      {verTabela && (
        <Animated.View entering={FadeIn.duration(220)} style={{ marginTop: espaco.sm }}>
          <View style={{ flexDirection: 'row', paddingVertical: 6 }}>
            {['Nº', 'Parcela', 'Juros', 'Saldo'].map((h) => (
              <Texto key={h} variante="legenda" style={{ flex: h === 'Nº' ? 0.5 : 1, textAlign: h === 'Nº' ? 'left' : 'right' }}>
                {h}
              </Texto>
            ))}
          </View>
          {r.tabela.slice(0, 120).map((p) => (
            <View key={p.n} style={{ flexDirection: 'row', paddingVertical: 5, borderTopWidth: 1, borderColor: c.borda }}>
              <Texto variante="legenda" style={{ flex: 0.5 }}>
                {p.n}
              </Texto>
              {[p.parcela, p.juros, p.saldo].map((v, i) => (
                <Texto key={i} variante="legenda" cor={c.texto} style={{ flex: 1, textAlign: 'right' }}>
                  {formatarReais(v)}
                </Texto>
              ))}
            </View>
          ))}
        </Animated.View>
      )}
    </>
  );
}

function SimAVista() {
  const { c } = useTema();
  const [preco, setPreco] = useState('3000');
  const [desconto, setDesconto] = useState('5');
  const [parcelas, setParcelas] = useState('10');
  const [rende, setRende] = useState('10');
  const r = aVistaOuParcelado({ preco: centavos(preco), descontoPct: numero(desconto), parcelas: numero(parcelas), rendimentoAnual: numero(rende) });
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
        <Campo rotulo="Preço cheio" prefixo="R$" valor={preco} onChange={setPreco} />
        <Campo rotulo="Desconto à vista" sufixo="%" valor={desconto} onChange={setDesconto} />
        <Campo rotulo="Parcelas sem juros" sufixo="x" valor={parcelas} onChange={setParcelas} />
        <Campo rotulo="Seu dinheiro rende ao ano" sufixo="%" valor={rende} onChange={setRende} />
      </View>
      <Animated.View key={r.melhor} entering={FadeIn.duration(250)} style={{ marginTop: espaco.md, padding: espaco.md, borderRadius: raio.md, backgroundColor: c.renda + '1F', flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Icone nome={r.melhor === 'avista' ? 'cash-check' : 'credit-card-check-outline'} size={28} color={c.renda} />
        <View style={{ flex: 1 }}>
          <Texto variante="forte">{r.melhor === 'avista' ? 'Compensa pagar à vista' : 'Compensa parcelar e deixar o dinheiro rendendo'}</Texto>
          <Texto variante="rotulo" style={{ marginTop: 2 }}>
            Diferença de {reais(r.diferenca)} a seu favor.
          </Texto>
        </View>
      </Animated.View>
      <Resultado
        itens={[
          { rotulo: 'À vista', valor: reais(r.aVista) },
          { rotulo: `${numero(parcelas)}x de`, valor: reais(r.parcela) },
          { rotulo: 'Custo real do parcelado hoje', valor: reais(r.custoParcelado) },
        ]}
      />
      <Texto variante="legenda" style={{ marginTop: espaco.sm }}>
        Parcelando, o dinheiro fica rendendo enquanto as parcelas são pagas. O &quot;custo real&quot; desconta esse rendimento das parcelas.
      </Texto>
    </>
  );
}

function TelaSimuladores() {
  const { c } = useTema();
  const insets = useSafeAreaInsets();
  const { sim } = useLocalSearchParams<{ sim?: Sim }>();
  const [atual, setAtual] = useState<Sim>(sim ?? 'investir');
  const info = SIMS.find((s) => s.id === atual)!;

  return (
    <AreaTeclado style={{ backgroundColor: c.fundo }}>
      <ScrollView contentContainerStyle={{ padding: espaco.md, paddingTop: insets.top + espaco.sm, paddingBottom: insets.bottom + 40 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <BotaoCirculo icone="chevron-left" rotulo="Voltar" onPress={() => router.back()} />
        <Animated.View entering={FadeInDown.duration(320)} style={{ marginTop: espaco.lg }}>
          <Texto variante="destaque" style={{ fontSize: 40, lineHeight: 46 }}>
            Simuladores
          </Texto>
          <Texto variante="rotulo" style={{ marginTop: 4 }}>
            Faça as contas antes de decidir
          </Texto>
        </Animated.View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -espaco.md, marginTop: espaco.md }} contentContainerStyle={{ gap: espaco.sm, paddingHorizontal: espaco.md }}>
          {SIMS.map((s, i) => {
            const ativo = s.id === atual;
            return (
              <Animated.View key={s.id} entering={FadeInDown.delay(80 + i * 50).duration(300)}>
                <Tocavel
                  escala={0.96}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setAtual(s.id);
                  }}
                  style={{ width: 132, padding: 12, borderRadius: raio.lg, backgroundColor: ativo ? c.destaque : c.card, borderWidth: 1, borderColor: ativo ? c.destaque : c.borda }}
                >
                  <Icone nome={s.icone} size={22} color={ativo ? c.sobreDestaque : c.texto} />
                  <Texto variante="forte" cor={ativo ? c.sobreDestaque : c.texto} style={{ marginTop: 6 }}>
                    {s.titulo}
                  </Texto>
                </Tocavel>
              </Animated.View>
            );
          })}
        </ScrollView>

        <TituloSecao texto={info.texto} />
        <Animated.View key={atual} entering={FadeIn.duration(250)}>
          <Card>
            {atual === 'investir' && <SimInvestir />}
            {atual === 'meta' && <SimMeta />}
            {atual === 'financiar' && <SimFinanciar />}
            {atual === 'avista' && <SimAVista />}
          </Card>
        </Animated.View>
      </ScrollView>
    </AreaTeclado>
  );
}

export default comTransicao(TelaSimuladores);
