import { getCalendarPermissions, requestCalendarPermissions } from 'expo-calendar';
import * as ImagePicker from 'expo-image-picker';
import { getPermissionsAsync as permContatos, requestPermissionsAsync as pedirContatos } from 'expo-contacts';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LeitorNotificacoes } from '../../modules/leitor-notificacoes';
import { Texto } from '../components/Texto';
import { Tocavel } from '../components/Tocavel';
import { BotaoCirculo, Icone, IconeCirculo } from '../components/ui';
import { espaco, fonte, raio, useTema } from '../tema';

import { comTransicao } from '../components/DepoisDaTransicao';
type Estado = 'ok' | 'pedir' | 'negado' | 'indisponivel';
type Item = { id: string; icone: string; cor: string; titulo: string; texto: string; estado: Estado; ligar: () => Promise<void> | void; opcional?: boolean };

/** Todas as permissões do app num lugar só: o que cada uma faz, se está ligada e um botão para ligar. */
function TelaPermissoes() {
  const { c } = useTema();
  const insets = useSafeAreaInsets();
  const [estados, setEstados] = useState<Record<string, Estado>>({});

  const conferir = useCallback(async () => {
    const e: Record<string, Estado> = {};
    try {
      const n = await Notifications.getPermissionsAsync();
      e.avisos = n.granted ? 'ok' : n.canAskAgain ? 'pedir' : 'negado';
    } catch {
      e.avisos = 'indisponivel';
    }
    e.leitor = !LeitorNotificacoes ? 'indisponivel' : LeitorNotificacoes.temPermissao() ? 'ok' : 'pedir';
    try {
      const a = await getCalendarPermissions();
      e.agenda = a.granted ? 'ok' : a.canAskAgain ? 'pedir' : 'negado';
    } catch {
      e.agenda = 'indisponivel';
    }
    try {
      const f = await ImagePicker.getMediaLibraryPermissionsAsync();
      e.fotos = f.granted ? 'ok' : f.canAskAgain ? 'pedir' : 'negado';
    } catch {
      e.fotos = 'indisponivel';
    }
    try {
      const ct = await permContatos();
      e.contatos = ct.granted ? 'ok' : ct.canAskAgain ? 'pedir' : 'negado';
    } catch {
      e.contatos = 'indisponivel';
    }
    setEstados(e);
  }, []);

  // confere de novo ao voltar das configurações do Android
  useEffect(() => {
    const t = setTimeout(conferir, 0);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && conferir());
    return () => {
      clearTimeout(t);
      sub.remove();
    };
  }, [conferir]);

  const abrirAjustesDoApp = () => Linking.openSettings();

  const itens: Item[] = [
    {
      id: 'avisos',
      icone: 'bell-ring-outline',
      cor: '#4F9DFF',
      titulo: 'Notificações do Merreca',
      texto: 'Compra registrada, conta que vence, boleto que chegou e retrospectiva.',
      estado: estados.avisos ?? 'pedir',
      ligar: async () => {
        if (estados.avisos === 'negado') return abrirAjustesDoApp();
        await Notifications.requestPermissionsAsync();
        conferir();
      },
    },
    {
      id: 'leitor',
      icone: 'bank-check',
      cor: '#22B585',
      titulo: 'Ler notificações dos bancos',
      texto: 'Lança sozinho as compras do Nubank, Flash, Carteira do Google e outros. Só lê apps de banco.',
      estado: estados.leitor ?? 'pedir',
      ligar: () => LeitorNotificacoes?.abrirConfiguracao(),
    },
    {
      id: 'bateria',
      icone: 'battery-heart-variant',
      cor: '#F5A524',
      titulo: 'Bateria sem restrições',
      texto: 'Para lançar na hora com o app fechado. Em Bateria, escolha "Sem restrições".',
      estado: 'pedir',
      opcional: true,
      ligar: abrirAjustesDoApp,
    },
    {
      id: 'agenda',
      icone: 'calendar-sync',
      cor: '#9B5CFF',
      titulo: 'Agenda do celular',
      texto: 'Manda os vencimentos para o Google Agenda e traz boletos anotados lá.',
      estado: estados.agenda ?? 'pedir',
      opcional: true,
      ligar: async () => {
        if (estados.agenda === 'negado') return abrirAjustesDoApp();
        await requestCalendarPermissions();
        conferir();
      },
    },
    {
      id: 'fotos',
      icone: 'image-outline',
      cor: '#EC4899',
      titulo: 'Fotos',
      texto: 'Foto de perfil e comprovantes. O app só vê a foto que você escolher.',
      estado: estados.fotos ?? 'pedir',
      opcional: true,
      ligar: async () => {
        if (estados.fotos === 'negado') return abrirAjustesDoApp();
        await ImagePicker.requestMediaLibraryPermissionsAsync();
        conferir();
      },
    },
    {
      id: 'contatos',
      icone: 'account-box-outline',
      cor: '#25D366',
      titulo: 'Contatos',
      texto: 'Escolher quem te deve e cobrar no WhatsApp. O app só guarda o contato que você escolher.',
      estado: estados.contatos ?? 'pedir',
      opcional: true,
      ligar: async () => {
        if (estados.contatos === 'negado') return abrirAjustesDoApp();
        await pedirContatos();
        conferir();
      },
    },
  ];

  const essenciais = itens.filter((i) => !i.opcional);
  const prontas = essenciais.filter((i) => i.estado === 'ok' || i.estado === 'indisponivel').length;

  return (
    <ScrollView contentContainerStyle={{ padding: espaco.md, paddingTop: insets.top + espaco.sm, paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false}>
      <BotaoCirculo icone="chevron-left" rotulo="Voltar" onPress={() => router.back()} />
      <Texto variante="destaque" style={{ fontSize: 34, marginTop: espaco.lg }}>
        Permissões
      </Texto>
      <Texto variante="rotulo" style={{ marginTop: 4 }}>
        {prontas === essenciais.length ? 'Tudo certo com o essencial ✅' : `${prontas} de ${essenciais.length} essenciais ligadas`}
      </Texto>

      {itens.map((it, i) => {
        const ok = it.estado === 'ok';
        const indisponivel = it.estado === 'indisponivel';
        const rotulo = ok ? 'Ligada' : indisponivel ? 'Só no APK' : it.id === 'bateria' ? 'Abrir' : it.estado === 'negado' ? 'Abrir ajustes' : 'Permitir';
        return (
          <Animated.View key={it.id} entering={FadeInDown.delay(60 + i * 50).duration(300)}>
            {(i === 0 || (it.opcional && !itens[i - 1].opcional)) && (
              <Texto variante="rotulo" style={{ marginTop: espaco.lg, marginBottom: espaco.sm, fontFamily: fonte.semi }}>
                {it.opcional ? 'Opcionais' : 'Essenciais'}
              </Texto>
            )}
            <View style={{ backgroundColor: c.card, borderRadius: raio.lg, padding: espaco.md, marginBottom: espaco.sm, borderWidth: 1, borderColor: ok ? c.renda + '55' : c.borda }}>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <IconeCirculo icone={it.icone} cor={it.cor} suave tamanho={44} />
                <View style={{ flex: 1 }}>
                  <Texto variante="forte">{it.titulo}</Texto>
                  <Texto variante="legenda" style={{ marginTop: 2, lineHeight: 17 }}>
                    {it.texto}
                  </Texto>
                </View>
              </View>
              <Tocavel
                vibrar={!ok}
                onPress={() => !ok && !indisponivel && it.ligar()}
                style={{ marginTop: 12, alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: raio.total, backgroundColor: ok ? c.renda + '22' : indisponivel ? c.fundo : c.destaque }}
              >
                <Icone nome={ok ? 'check-circle' : indisponivel ? 'information-outline' : 'arrow-right'} size={16} color={ok ? c.renda : indisponivel ? c.textoSec : c.sobreDestaque} />
                <Texto variante="legenda" cor={ok ? c.renda : indisponivel ? c.textoSec : c.sobreDestaque} style={{ fontFamily: fonte.negrito }}>
                  {rotulo}
                </Texto>
              </Tocavel>
            </View>
          </Animated.View>
        );
      })}
    </ScrollView>
  );
}

export default comTransicao(TelaPermissoes);
