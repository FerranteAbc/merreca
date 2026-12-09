import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { comTransicao } from '../components/DepoisDaTransicao';
import { Caixinhas } from '../components/planejar/Caixinhas';
import { espaco } from '../tema';

/** Caixinhas numa tela própria (aberta pelos Ajustes), com a transição normal da pilha. */
function TelaCaixinhas() {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView contentContainerStyle={{ padding: espaco.md, paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false}>
      <Caixinhas />
    </ScrollView>
  );
}

export default comTransicao(TelaCaixinhas, { cabecalho: true });
