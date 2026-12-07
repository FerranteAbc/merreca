import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { Texto } from '../Texto';
import { Tocavel } from '../Tocavel';
import { Card, EstadoVazio, Icone, IconeCirculo, Separador, TituloSecao } from '../ui';
import { cacarAssinaturas, ignorarAssinatura, listarRecorrentes, type Recorrente, type SugestaoFixo } from '../../db/extras';
import { espaco, fonte, raio, useDinheiro, useTema } from '../../tema';
import { mesAtual } from '../../utils/formato';
import { useFocoEDados } from '../../utils/recarregar';

/** Seção "Fixos" da aba Planejar: gastos que se repetem todo mês + caçador de assinaturas. */
export function Fixos() {
  const db = useSQLiteContext();
  const { c } = useTema();
  const dinheiro = useDinheiro();
  const [fixos, setFixos] = useState<Recorrente[]>([]);
  const [sugestoes, setSugestoes] = useState<SugestaoFixo[]>([]);

  const carregar = useCallback(async () => {
    setFixos(await listarRecorrentes(db));
    setSugestoes(await cacarAssinaturas(db));
  }, [db]);
  useFocoEDados(
    useCallback(() => {
      carregar();
    }, [carregar]),
  );

  const ativos = fixos.filter((f) => f.ativa);
  const totalDespesas = ativos.filter((f) => f.tipo === 'despesa').reduce((s, f) => s + f.valor_centavos, 0);
  const totalReceitas = ativos.filter((f) => f.tipo === 'renda').reduce((s, f) => s + f.valor_centavos, 0);
  const mes = mesAtual();

  async function ignorar(s: SugestaoFixo) {
    await ignorarAssinatura(db, s.chave);
    setSugestoes((atual) => atual.filter((x) => x.chave !== s.chave));
  }

  return (
    <View>
      {fixos.length > 0 && (
        <Card>
          <View style={{ flexDirection: 'row' }}>
            <View style={{ flex: 1 }}>
              <Texto variante="rotulo">Saem todo mês</Texto>
              <Texto variante="titulo" style={{ marginTop: 4 }}>
                {dinheiro(totalDespesas)}
              </Texto>
            </View>
            {totalReceitas > 0 && (
              <View style={{ flex: 1 }}>
                <Texto variante="rotulo">Entram todo mês</Texto>
                <Texto variante="titulo" cor={c.renda} style={{ marginTop: 4 }}>
                  {dinheiro(totalReceitas)}
                </Texto>
              </View>
            )}
          </View>
          <Texto variante="legenda" style={{ marginTop: 6 }}>
            São lançados sozinhos no dia certo. Você recebe um aviso na véspera.
          </Texto>
        </Card>
      )}

      {/* Caçador de assinaturas */}
      {sugestoes.length > 0 && (
        <>
          <TituloSecao texto="Encontrei cobranças repetidas" />
          <Card style={{ paddingVertical: 4, borderWidth: 1, borderColor: c.destaque + '66' }}>
            <Texto variante="legenda" style={{ marginTop: 8, marginBottom: 4, lineHeight: 17 }}>
              Esses gastos apareceram em vários meses com o mesmo valor. Ainda usa? Transforme em fixo para controlar ou ignore.
            </Texto>
            {sugestoes.map((s, i) => (
              <Animated.View key={s.chave} exiting={FadeOut.duration(200)} layout={LinearTransition.duration(250)}>
                {i > 0 && <Separador />}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}>
                  <IconeCirculo icone={s.icone} cor={s.cor} suave />
                  <View style={{ flex: 1 }}>
                    <Texto variante="forte" numberOfLines={1}>
                      {s.nome}
                    </Texto>
                    <Texto variante="legenda">
                      {dinheiro(s.valor)} · em {s.meses} meses
                    </Texto>
                  </View>
                  <Tocavel
                    vibrar
                    onPress={() =>
                      router.push({
                        pathname: '/recorrente',
                        params: {
                          nome: s.nome,
                          valor: String(s.valor),
                          categoriaId: String(s.categoria_id),
                          servicoId: s.servico_id ? String(s.servico_id) : '',
                          contaId: String(s.conta_id),
                          dia: String(s.dia),
                        },
                      })
                    }
                    style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: raio.total, backgroundColor: c.destaque }}
                  >
                    <Texto variante="legenda" cor={c.sobreDestaque} style={{ fontFamily: fonte.negrito }}>
                      Virar fixo
                    </Texto>
                  </Tocavel>
                  <Tocavel onPress={() => ignorar(s)} hitSlop={8} style={{ padding: 4 }}>
                    <Icone nome="close" size={18} color={c.textoSec} />
                  </Tocavel>
                </View>
              </Animated.View>
            ))}
          </Card>
        </>
      )}

      {fixos.length === 0 && sugestoes.length === 0 && (
        <EstadoVazio icone="calendar-refresh-outline" titulo="Nada fixo ainda" texto="Aluguel, academia, streaming, salário... Cadastre uma vez e o app lança todo mês sozinho." />
      )}

      {fixos.length > 0 && <TituloSecao texto="Seus fixos" />}
      {fixos.length > 0 && (
        <Card style={{ paddingVertical: 4 }}>
          {fixos.map((f, i) => {
            const lancadoEsteMes = f.ultimo_mes !== null && f.ultimo_mes >= mes;
            return (
              <Animated.View key={f.id} entering={FadeInDown.delay(i * 40).duration(250)}>
                {i > 0 && <Separador />}
                <Tocavel
                  escala={0.98}
                  onPress={() => router.push({ pathname: '/recorrente', params: { id: String(f.id) } })}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, opacity: f.ativa ? 1 : 0.45 }}
                >
                  <IconeCirculo icone={f.servico_icone ?? f.categoria_icone} cor={f.servico_cor ?? f.categoria_cor} suave />
                  <View style={{ flex: 1 }}>
                    <Texto variante="forte" numberOfLines={1}>
                      {f.descricao || f.servico_nome || f.categoria_nome}
                    </Texto>
                    <Texto variante="legenda">
                      Todo dia {f.dia} · {f.conta_nome}
                      {f.ativa ? (lancadoEsteMes ? ' · ✓ lançado este mês' : '') : ' · pausado'}
                    </Texto>
                  </View>
                  <Texto variante="forte" cor={f.tipo === 'renda' ? c.renda : c.texto}>
                    {f.tipo === 'renda' ? '+' : '−'} {dinheiro(f.valor_centavos)}
                  </Texto>
                </Tocavel>
              </Animated.View>
            );
          })}
        </Card>
      )}

      <Tocavel
        vibrar
        onPress={() => router.push('/recorrente')}
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 14, borderRadius: raio.md + 4, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.textoSec, marginTop: espaco.sm }}
      >
        <Icone nome="plus" size={18} color={c.texto} />
        <Texto variante="forte">Novo gasto fixo</Texto>
      </Tocavel>
    </View>
  );
}
