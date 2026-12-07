import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SeletorMes } from '../../components/SeletorMes';
import { Texto } from '../../components/Texto';
import { Tocavel } from '../../components/Tocavel';
import { mostrarToast } from '../../components/Toast';
import { ValorAnimado } from '../../components/ValorAnimado';
import { BarraProgresso, Card, corDoUso, EstadoVazio, IconeCirculo, ModalValor, TituloSecao } from '../../components/ui';
import { definirOrcamento, listarCategorias, listarOrcamentos, type Categoria, type Orcamento } from '../../db/banco';
import { espaco, fonte, useDinheiro, useTema } from '../../tema';
import { mesAtual } from '../../utils/formato';
import { useFocoEDados } from '../../utils/recarregar';

/** Seção "Limites" da aba Planejar: limite mensal por categoria. */
export function Limites() {
  const db = useSQLiteContext();
  const { c } = useTema();
  const dinheiro = useDinheiro();
  const [anoMes, setAnoMes] = useState(mesAtual());
  const [orcamentos, setOrcamentos] = useState<Orcamento[]>([]);
  const [semLimite, setSemLimite] = useState<Categoria[]>([]);
  const [editando, setEditando] = useState<{ id: number; nome: string; limite?: number } | null>(null);

  const carregar = useCallback(async () => {
    const orc = await listarOrcamentos(db, anoMes);
    const cats = await listarCategorias(db, 'despesa');
    setOrcamentos(orc);
    setSemLimite(cats.filter((x) => !orc.some((o) => o.categoria_id === x.id)));
  }, [db, anoMes]);

  useFocoEDados(
    useCallback(() => {
      carregar();
    }, [carregar]),
  );

  async function salvar(centavos: number | null) {
    if (!editando) return;
    await definirOrcamento(db, editando.id, centavos);
    mostrarToast(centavos === null ? 'Limite removido' : `Limite de ${editando.nome} salvo`);
    setEditando(null);
    carregar();
  }

  const totalLimite = orcamentos.reduce((s, o) => s + o.limite_centavos, 0);
  const totalGasto = orcamentos.reduce((s, o) => s + o.gasto_centavos, 0);
  const corTotal = corDoUso(c, totalGasto, totalLimite || 1);

  return (
    <View>
      <SeletorMes anoMes={anoMes} onChange={setAnoMes} />

      {orcamentos.length > 0 ? (
        <Card>
          <Texto variante="rotulo">Gasto nas categorias com limite</Texto>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginVertical: 6 }}>
            <ValorAnimado centavos={totalGasto} variante="titulo" />
            <Texto variante="rotulo">de {dinheiro(totalLimite)}</Texto>
          </View>
          <BarraProgresso valor={totalGasto} maximo={totalLimite} cor={corTotal} altura={12} />
          <Texto variante="legenda" cor={totalLimite >= totalGasto ? c.textoSec : c.despesa} style={{ marginTop: 8 }}>
            {totalLimite >= totalGasto
              ? `Ainda pode gastar ${dinheiro(totalLimite - totalGasto)} este mês`
              : `Passou ${dinheiro(totalGasto - totalLimite)} do planejado`}
          </Texto>
        </Card>
      ) : (
        <EstadoVazio
          icone="bullseye-arrow"
          titulo="Crie seu primeiro limite"
          texto="Escolha uma categoria abaixo e defina quanto quer gastar por mês. Avisamos quando chegar a 80%."
        />
      )}

      {orcamentos.length > 0 && <TituloSecao texto="Seus limites" />}
      {orcamentos.map((o, i) => {
        const cor = corDoUso(c, o.gasto_centavos, o.limite_centavos);
        const restante = o.limite_centavos - o.gasto_centavos;
        return (
          <Tocavel key={o.categoria_id} escala={0.98} onPress={() => setEditando({ id: o.categoria_id, nome: o.nome, limite: o.limite_centavos })}>
            <Card indice={i + 1}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md, marginBottom: 12 }}>
                <IconeCirculo icone={o.icone} cor={o.cor} suave />
                <View style={{ flex: 1 }}>
                  <Texto variante="forte">{o.nome}</Texto>
                  <Texto variante="legenda" style={{ marginTop: 2 }}>
                    {dinheiro(o.gasto_centavos)} de {dinheiro(o.limite_centavos)}
                  </Texto>
                </View>
                <View style={{ backgroundColor: cor + '22', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
                  <Texto variante="legenda" cor={cor} style={{ fontFamily: fonte.negrito }}>
                    {((o.gasto_centavos / o.limite_centavos) * 100).toFixed(0)}%
                  </Texto>
                </View>
              </View>
              <BarraProgresso valor={o.gasto_centavos} maximo={o.limite_centavos} cor={cor} />
              <Texto variante="legenda" cor={restante < 0 ? c.despesa : c.textoSec} style={{ marginTop: 8 }}>
                {restante >= 0 ? `Restam ${dinheiro(restante)}` : `Excedeu ${dinheiro(-restante)}`}
              </Texto>
            </Card>
          </Tocavel>
        );
      })}

      {semLimite.length > 0 && <TituloSecao texto="Definir limite para" />}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {semLimite.map((x, i) => (
          <Animated.View key={x.id} entering={FadeIn.delay(i * 30).duration(320)} style={{ width: '25%', marginBottom: espaco.md }}>
            <Tocavel vibrar onPress={() => setEditando({ id: x.id, nome: x.nome })} style={{ alignItems: 'center' }}>
              <IconeCirculo icone={x.icone} cor={x.cor} tamanho={50} suave />
              <Texto variante="legenda" cor={c.texto} numberOfLines={1} style={{ marginTop: 6, maxWidth: 80 }}>
                {x.nome}
              </Texto>
            </Tocavel>
          </Animated.View>
        ))}
      </View>

      <ModalValor
        visivel={!!editando}
        titulo={`Limite mensal · ${editando?.nome ?? ''}`}
        valorInicial={editando?.limite}
        onSalvar={salvar}
        onRemover={editando?.limite ? () => salvar(null) : undefined}
        onFechar={() => setEditando(null)}
      />
    </View>
  );
}
