import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { comTransicao } from '../components/DepoisDaTransicao';
import { Fixos } from '../components/planejar/Fixos';
import { espaco } from '../tema';

/** Gastos fixos numa tela própria (aberta pelos Ajustes), com a transição normal da pilha. */
function TelaFixos() {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView contentContainerStyle={{ padding: espaco.md, paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false}>
      <Fixos />
    </ScrollView>
  );
}

export default comTransicao(TelaFixos, { cabecalho: true });
