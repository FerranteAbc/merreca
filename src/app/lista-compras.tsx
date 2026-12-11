import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { comTransicao } from '../components/DepoisDaTransicao';
import { Texto } from '../components/Texto';
import { Tocavel } from '../components/Tocavel';
import { mostrarToast } from '../components/Toast';
import { Card, EstadoVazio, Icone, ModalValor } from '../components/ui';
import { listarContas } from '../db/banco';
import { adicionarItem, excluirItem, finalizarCompra, limiteDoMercado, listarItens, marcarItem, totalItens, type ItemLista } from '../db/listaCompras';
import { espaco, fonte, raio, useDinheiro, useTema } from '../tema';
import { avisarMudancaDeDados, useFocoEDados } from '../utils/recarregar';
import { avisar } from '../components/Aviso';

type Limite = Awaited<ReturnType<typeof limiteDoMercado>>;

/** Lista do mercado: mostra quanto a lista vai custar e quanto ainda cabe no limite de Mercado. */
function TelaListaCompras() {
  const db = useSQLiteContext();
  const { c } = useTema();
  const insets = useSafeAreaInsets();
  const dinheiro = useDinheiro();
  const [itens, setItens] = useState<ItemLista[]>([]);
  const [lim, setLim] = useState<Limite>(null);
  const [texto, setTexto] = useState('');
  const [pagando, setPagando] = useState(false);

  const carregar = useCallback(() => {
    listarItens(db).then(setItens);
    limiteDoMercado(db).then(setLim);
  }, [db]);
  useFocoEDados(carregar);

  async function adicionar() {
    if (!texto.trim()) return;
    await adicionarItem(db, texto);
    setTexto('');
    carregar();
  }

  const estimado = totalItens(itens);
  const noCarrinho = totalItens(itens.filter((i) => i.comprado));
  const cabe = lim?.limite ? lim.limite - lim.gasto : null;
  const passa = cabe !== null && estimado > cabe;

  async function pagar(valor: number) {
    if (!lim) return avisar('Sem categoria Mercado', 'Crie uma categoria chamada Mercado para lançar a compra.');
    const contas = await listarContas(db);
    const conta = contas.find((x) => x.tipo !== 'cartao') ?? contas[0];
    if (!conta) return;
    await finalizarCompra(db, valor, conta.id, lim.categoriaId);
    setPagando(false);
    mostrarToast(`Compra de ${dinheiro(valor)} lançada em ${lim.nome}`);
    avisarMudancaDeDados();
    carregar();
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: espaco.md, paddingBottom: insets.bottom + 120 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {/* quanto a lista custa x quanto cabe no limite */}
        <Card style={{ backgroundColor: passa ? c.despesa + '14' : c.card }}>
          <View style={{ flexDirection: 'row', gap: espaco.md }}>
            <View style={{ flex: 1 }}>
              <Texto variante="legenda">Lista estimada</Texto>
              <Texto variante="titulo">{dinheiro(estimado)}</Texto>
            </View>
            <View style={{ flex: 1 }}>
              <Texto variante="legenda">{cabe !== null ? `Cabe no limite de ${lim?.nome}` : 'Gasto no mercado no mês'}</Texto>
              <Texto variante="titulo" cor={cabe !== null ? (cabe - estimado < 0 ? c.despesa : c.renda) : c.texto}>
                {dinheiro(cabe !== null ? Math.max(cabe, 0) : (lim?.gasto ?? 0))}
              </Texto>
            </View>
          </View>
          {cabe !== null && lim?.limite ? (
            <View style={{ height: 8, borderRadius: 4, backgroundColor: c.borda, overflow: 'hidden', marginTop: 10, flexDirection: 'row' }}>
              <View style={{ width: `${Math.min(100, (lim.gasto / lim.limite) * 100)}%`, backgroundColor: c.textoSec }} />
              <View style={{ width: `${Math.max(0, Math.min(100 - (lim.gasto / lim.limite) * 100, (estimado / lim.limite) * 100))}%`, backgroundColor: passa ? c.despesa : c.destaque }} />
            </View>
          ) : null}
          <Texto variante="legenda" cor={passa ? c.despesa : c.textoSec} style={{ marginTop: 8 }}>
            {passa
              ? `A lista passa ${dinheiro(estimado - (cabe ?? 0))} do limite. Dá para tirar algo?`
              : cabe !== null
                ? `Depois da lista ainda sobram ${dinheiro((cabe ?? 0) - estimado)} no limite.`
                : 'Crie um limite para Mercado em Planejar para ver quanto cabe.'}
          </Texto>
        </Card>

        {/* adicionar: "2 leite 5,90" */}
        <View style={{ flexDirection: 'row', gap: espaco.sm, marginBottom: espaco.md }}>
          <TextInput
            value={texto}
            onChangeText={setTexto}
            onSubmitEditing={adicionar}
            blurOnSubmit={false}
            returnKeyType="done"
            placeholder='Ex.: "2 leite 5,90" ou "arroz"'
            placeholderTextColor={c.textoSec}
            style={{ flex: 1, backgroundColor: c.card, borderRadius: raio.md, borderWidth: 1, borderColor: c.borda, paddingHorizontal: espaco.md, paddingVertical: 13, fontSize: 15, fontFamily: fonte.medio, color: c.texto }}
          />
          <Tocavel vibrar onPress={adicionar} style={{ width: 52, borderRadius: raio.md, backgroundColor: c.destaque, alignItems: 'center', justifyContent: 'center' }}>
            <Icone nome="plus" size={26} color={c.sobreDestaque} />
          </Tocavel>
        </View>

        {itens.length === 0 && <EstadoVazio icone="cart-outline" titulo="Lista vazia" texto="Escreva o item e, se quiser, a quantidade e o preço. O preço fica guardado para a próxima vez." />}

        {itens.map((i, k) => (
          <Animated.View key={i.id} entering={FadeInDown.delay(Math.min(k, 8) * 30).duration(240)} layout={LinearTransition.duration(200)}>
            <Tocavel
              escala={0.99}
              onPress={async () => (await marcarItem(db, i.id, !i.comprado), carregar())}
              onLongPress={async () => (await excluirItem(db, i.id), carregar())}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.card, borderRadius: raio.md, padding: 14, marginBottom: 8, opacity: i.comprado ? 0.55 : 1 }}
            >
              <Icone nome={i.comprado ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'} size={24} color={i.comprado ? c.renda : c.textoSec} />
              <Texto variante="forte" style={{ flex: 1, textDecorationLine: i.comprado ? 'line-through' : 'none' }} numberOfLines={1}>
                {i.quantidade > 1 ? `${i.quantidade}x ` : ''}
                {i.nome}
              </Texto>
              {i.preco_centavos !== null && <Texto variante="rotulo">{dinheiro(i.preco_centavos * i.quantidade)}</Texto>}
            </Tocavel>
          </Animated.View>
        ))}
        {itens.length > 0 && (
          <Texto variante="legenda" style={{ textAlign: 'center', marginTop: 4 }}>
            Toque para marcar · segure para tirar da lista
          </Texto>
        )}
      </ScrollView>

      {itens.some((i) => i.comprado) && (
        <Tocavel
          vibrar
          onPress={() => setPagando(true)}
          style={{ position: 'absolute', left: espaco.md, right: espaco.md, bottom: insets.bottom + espaco.md, height: 56, borderRadius: 28, backgroundColor: c.destaque, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
        >
          <Icone nome="cart-check" size={22} color={c.sobreDestaque} />
          <Texto variante="subtitulo" cor={c.sobreDestaque}>
            Paguei{noCarrinho ? ` (~${dinheiro(noCarrinho)})` : ''}
          </Texto>
        </Tocavel>
      )}
      <ModalValor visivel={pagando} titulo="Quanto deu a compra?" valorInicial={noCarrinho || undefined} textoSalvar="Lançar" onSalvar={pagar} onFechar={() => setPagando(false)} />
    </View>
  );
}

export default comTransicao(TelaListaCompras, { cabecalho: true });
