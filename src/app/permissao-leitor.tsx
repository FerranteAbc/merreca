import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { AppState, ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LeitorNotificacoes } from '../../modules/leitor-notificacoes';
import { Texto } from '../components/Texto';
import { mostrarToast } from '../components/Toast';
import { Botao, Icone, IconeCirculo } from '../components/ui';
import { definirAjuste } from '../db/banco';
import { espaco, raio, useTema } from '../tema';
import { pedirPermissao } from '../utils/notificacoes';

/**
 * Convite (aparece uma vez) para liberar a leitura das notificações dos bancos.
 * O Android não tem janelinha de "Permitir" para isso: é preciso ligar o Merreca na
 * tela "Acesso a notificações" das configurações. Esta tela explica e leva até lá.
 */
export default function TelaPermissaoLeitor() {
  const db = useSQLiteContext();
  const { c } = useTema();
  const insets = useSafeAreaInsets();
  const [foiAsConfiguracoes, setFoiAsConfiguracoes] = useState(false);

  // ao voltar das configurações: se ligou, agradece e fecha
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (e) => {
      if (e !== 'active' || !foiAsConfiguracoes || !LeitorNotificacoes) return;
      if (LeitorNotificacoes.temPermissao()) {
        await definirAjuste(db, 'convidouLeitor', '1');
        await pedirPermissao(); // para o aviso "compra registrada" aparecer no celular
        mostrarToast('Pronto! As compras dos bancos vão entrar sozinhas');
        router.back();
      }
    });
    return () => sub.remove();
  }, [db, foiAsConfiguracoes]);

  async function agoraNao() {
    await definirAjuste(db, 'convidouLeitor', '1');
    router.back();
  }

  const passos = [
    { icone: 'gesture-tap', texto: 'Toque em "Ativar" aqui embaixo.' },
    { icone: 'toggle-switch-outline', texto: 'Na lista "Acesso a notificações", ache o Merreca e ligue a chave.' },
    { icone: 'keyboard-return', texto: 'Volte para o Merreca. Pronto!' },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: c.fundo }}>
      <ScrollView contentContainerStyle={{ padding: espaco.lg, paddingTop: insets.top + espaco.xl, paddingBottom: espaco.lg }}>
        <Animated.View entering={FadeIn.duration(400)} style={{ alignItems: 'center' }}>
          <View style={{ width: 96, height: 96, borderRadius: 32, backgroundColor: c.destaque, alignItems: 'center', justifyContent: 'center' }}>
            <Icone nome="bell-ring-outline" size={48} color={c.sobreDestaque} />
          </View>
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(100).duration(350)}>
          <Texto variante="destaque" style={{ fontSize: 32, lineHeight: 38, textAlign: 'center', marginTop: espaco.lg }}>
            Lance suas compras sem digitar nada
          </Texto>
          <Texto variante="corpo" sec style={{ textAlign: 'center', marginTop: espaco.sm, lineHeight: 22 }}>
            Quando o Nubank, a Google Carteira ou outro banco avisar uma compra, o Merreca lança sozinho, com categoria e conta.
          </Texto>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(200).duration(350)} style={{ marginTop: espaco.xl, gap: espaco.md }}>
          {passos.map((p, i) => (
            <View key={p.icone} style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }}>
                <Texto variante="forte">{i + 1}</Texto>
              </View>
              <IconeCirculo icone={p.icone} cor={c.primaria} suave tamanho={36} />
              <Texto variante="corpo" style={{ flex: 1 }}>
                {p.texto}
              </Texto>
            </View>
          ))}
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(300).duration(350)} style={{ marginTop: espaco.xl, padding: espaco.md, borderRadius: raio.lg, backgroundColor: c.card, gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Icone nome="shield-check-outline" size={20} color={c.renda} />
            <Texto variante="rotulo" cor={c.texto} style={{ flex: 1, lineHeight: 20 }}>
              O Android avisa que o app poderia ler todas as notificações. O Merreca só olha apps de banco e carteira e só guarda avisos com valor em R$. O resto é descartado na hora, e nada sai do celular.
            </Texto>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Icone nome="information-outline" size={20} color={c.textoSec} />
            <Texto variante="rotulo" style={{ flex: 1, lineHeight: 20 }}>
              Se a opção aparecer bloqueada (&quot;configuração restrita&quot;), vá em Configurações › Apps › Merreca › menu ⋮ › Permitir configurações restritas, e tente de novo.
            </Texto>
          </View>
        </Animated.View>
      </ScrollView>

      <View style={{ padding: espaco.lg, paddingBottom: insets.bottom + espaco.md }}>
        <Botao
          texto="Ativar"
          icone="bell-check-outline"
          onPress={() => {
            setFoiAsConfiguracoes(true);
            LeitorNotificacoes?.abrirConfiguracao();
          }}
        />
        <Botao texto="Agora não" variante="secundario" onPress={agoraNao} />
        <Texto variante="legenda" style={{ textAlign: 'center', marginTop: espaco.sm }}>
          Dá para ativar depois em Ajustes › Compras dos bancos.
        </Texto>
      </View>
    </View>
  );
}
