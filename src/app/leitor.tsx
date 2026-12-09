import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { AppState, ScrollView, Switch, View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LeitorNotificacoes } from '../../modules/leitor-notificacoes';
import { Texto } from '../components/Texto';
import { Tocavel } from '../components/Tocavel';
import { mostrarToast } from '../components/Toast';
import { Botao, Card, Icone, IconeCirculo, TituloSecao } from '../components/ui';
import { definirAjuste, listarTodasCategorias, type Categoria } from '../db/banco';
import { lancarAutomatico, montarSugestoes, pendentesNativas, registrarSugestao, type Sugestao } from '../db/importarNotificacoes';
import { useModo } from '../seguranca/modo';
import { espaco, raio, useDinheiro, useTema } from '../tema';
import { formatarData } from '../utils/formato';
import { avisarMudancaDeDados } from '../utils/recarregar';
import { pedirPermissao } from '../utils/notificacoes';

import { comTransicao } from '../components/DepoisDaTransicao';
function TelaLeitor() {
  const db = useSQLiteContext();
  const { c } = useTema();
  const { disfarce } = useModo();
  const dinheiro = useDinheiro();
  const insets = useSafeAreaInsets();
  const [permissao, setPermissao] = useState(false);
  const [ativo, setAtivo] = useState(true);
  const [automatico, setAutomatico] = useState(true);
  const [sugestoes, setSugestoes] = useState<Sugestao[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);

  const carregar = useCallback(async () => {
    if (!LeitorNotificacoes) return;
    setPermissao(LeitorNotificacoes.temPermissao());
    setAtivo(LeitorNotificacoes.estaAtivo());
    setAutomatico(await lancarAutomatico(db));
    setCategorias(await listarTodasCategorias(db));
    if (!disfarce) setSugestoes((await montarSugestoes(db, pendentesNativas())).sugestoes);
  }, [db, disfarce]);

  // confere de novo quando a pessoa volta das configurações do Android
  useEffect(() => {
    const t = setTimeout(carregar, 0);
    const sub = AppState.addEventListener('change', (e) => e === 'active' && carregar());
    return () => {
      clearTimeout(t);
      sub.remove();
    };
  }, [carregar]);

  if (!LeitorNotificacoes)
    return (
      <View style={{ flex: 1, backgroundColor: c.fundo, padding: espaco.md }}>
        <Card>
          <Texto variante="corpo">Este recurso precisa do APK do Merreca (não funciona no Expo Go). Gere o APK novo e abra esta tela por ele.</Texto>
        </Card>
      </View>
    );

  async function adicionar(s: Sugestao) {
    // a importação automática pode ter lançado esta compra enquanto a tela estava aberta
    if (!pendentesNativas().some((n) => n.id === s.notificacao.id)) return carregar();
    await registrarSugestao(db, s);
    LeitorNotificacoes!.remover([s.notificacao.id]);
    mostrarToast('Lançado');
    avisarMudancaDeDados();
    carregar();
  }
  function ignorar(s: Sugestao) {
    LeitorNotificacoes!.remover([s.notificacao.id]);
    carregar();
  }

  const cat = (id: number) => categorias.find((x) => x.id === id);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.fundo }} contentContainerStyle={{ padding: espaco.md, paddingBottom: insets.bottom + 40 }}>
      <Card>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <IconeCirculo icone={permissao ? 'bell-check-outline' : 'bell-off-outline'} cor={permissao ? c.renda : c.alerta} />
          <View style={{ flex: 1 }}>
            <Texto variante="forte">{permissao ? 'Acesso liberado' : 'Acesso desligado'}</Texto>
            <Texto variante="legenda">
              {permissao ? 'As compras avisadas pelos bancos entram no Merreca quando você abrir o app.' : 'Libere "Acesso a notificações" para o Merreca nas configurações do Android.'}
            </Texto>
          </View>
        </View>
        <Botao
          texto={permissao ? 'Abrir configurações do Android' : 'Liberar acesso'}
          icone="cog-outline"
          variante={permissao ? 'secundario' : undefined}
          onPress={async () => {
            await pedirPermissao(); // aviso "compra registrada" no celular
            LeitorNotificacoes!.abrirConfiguracao();
          }}
        />
      </Card>

      {permissao && (
        <Card indice={1}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Texto variante="forte">Ler notificações dos bancos</Texto>
              <Texto variante="legenda">Desligado, o Merreca ignora tudo (sem precisar tirar a permissão).</Texto>
            </View>
            <Switch
              value={ativo}
              onValueChange={(v) => {
                LeitorNotificacoes!.definirAtivo(v);
                setAtivo(v);
              }}
              trackColor={{ true: c.primaria, false: c.borda }}
            />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: espaco.md, opacity: ativo ? 1 : 0.5 }}>
            <View style={{ flex: 1 }}>
              <Texto variante="forte">Lançar automaticamente</Texto>
              <Texto variante="legenda">Desligado, cada compra espera você confirmar aqui.</Texto>
            </View>
            <Switch
              disabled={!ativo}
              value={automatico}
              onValueChange={async (v) => {
                await definirAjuste(db, 'leitorAutomatico', v ? '1' : '0');
                setAutomatico(v);
              }}
              trackColor={{ true: c.primaria, false: c.borda }}
            />
          </View>
        </Card>
      )}

      {sugestoes.length > 0 && (
        <>
          <TituloSecao texto={`Para revisar (${sugestoes.length})`} />
          {sugestoes.map((s, i) => {
            const k = cat(s.categoriaId);
            return (
              <Animated.View key={s.notificacao.id} entering={FadeInDown.delay(i * 40).duration(260)} exiting={FadeOut.duration(150)} style={{ marginBottom: 10 }}>
                <Card>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    {k && <IconeCirculo icone={k.icone} cor={k.cor} suave />}
                    <View style={{ flex: 1 }}>
                      <Texto variante="forte" numberOfLines={1}>
                        {s.comentario || k?.nome || 'Compra'}
                      </Texto>
                      <Texto variante="legenda">
                        {s.notificacao.banco} · {formatarData(s.data)}
                        {s.duplicada ? ' · parece já lançada' : s.confirmar ? (s.comentario.startsWith('Boleto') ? ' · lance quando pagar' : ' · valor alto, confira') : ''}
                      </Texto>
                    </View>
                    <Texto variante="forte" cor={s.tipo === 'renda' ? c.renda : c.texto}>
                      {s.tipo === 'renda' ? '+ ' : ''}
                      {dinheiro(s.valorCentavos)}
                    </Texto>
                  </View>
                  <View style={{ flexDirection: 'row', gap: espaco.sm, marginTop: espaco.md }}>
                    {[
                      { t: 'Ignorar', f: () => ignorar(s), principal: false },
                      { t: 'Lançar', f: () => adicionar(s), principal: true },
                    ].map((b) => (
                      <Tocavel key={b.t} vibrar onPress={b.f} style={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: raio.total, backgroundColor: b.principal ? c.destaque : c.cardElevado }}>
                        <Texto variante="forte" cor={b.principal ? c.sobreDestaque : c.texto}>
                          {b.t}
                        </Texto>
                      </Tocavel>
                    ))}
                  </View>
                </Card>
              </Animated.View>
            );
          })}
        </>
      )}

      <TituloSecao texto="Como funciona" />
      <Card indice={2}>
        {[
          { i: 'bank-outline', t: `Só lê apps de banco e carteira: ${LeitorNotificacoes.appsPermitidos().join(', ')}.` },
          { i: 'filter-outline', t: 'Só guarda avisos com valor em R$. Notificações de outros apps (WhatsApp, e-mail...) são descartadas na hora, sem serem salvas.' },
          { i: 'lightning-bolt-outline', t: 'Lança na hora, mesmo com o app fechado. Se o Android segurar (economia de bateria), lança quando você abrir o app.' },
          { i: 'cellphone-lock', t: 'Tudo fica no celular. Depois de lançada, a notificação é apagada da fila.' },
          { i: 'content-duplicate', t: 'Se você já lançou o mesmo valor no mesmo dia, ela fica aqui para revisar em vez de duplicar.' },
          { i: 'barcode', t: 'Boleto novo vai para a Agenda, com lembrete. Valor acima de R$ 5.000 espera aqui até você tocar em Lançar.' },
          { i: 'chart-line-variant', t: 'Cotação, cripto, investimento, saldo e propaganda são ignorados.' },
        ].map((x, i) => (
          <View key={x.i} style={{ flexDirection: 'row', gap: 10, marginTop: i ? espaco.md : 0 }}>
            <Icone nome={x.i} size={20} color={c.textoSec} />
            <Texto variante="rotulo" cor={c.texto} style={{ flex: 1, lineHeight: 20 }}>
              {x.t}
            </Texto>
          </View>
        ))}
      </Card>
    </ScrollView>
  );
}

export default comTransicao(TelaLeitor, { cabecalho: true });
