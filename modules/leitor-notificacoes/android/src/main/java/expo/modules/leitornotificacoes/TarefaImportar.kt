package expo.modules.leitornotificacoes

import android.content.Context
import android.content.Intent
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

/**
 * Roda o JavaScript do app em segundo plano (sem abrir nenhuma tela) para lançar as
 * compras que acabaram de chegar. O JS registra a tarefa "MerrecaImportar" em index.ts.
 * Se não der para rodar agora, a fila continua guardada e é lançada quando o app abrir.
 */
class TarefaImportar : HeadlessJsTaskService() {
  override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig =
    HeadlessJsTaskConfig("MerrecaImportar", Arguments.createMap(), 60_000L, true)

  companion object {
    fun iniciar(ctx: Context) {
      try {
        HeadlessJsTaskService.acquireWakeLockNow(ctx)
        ctx.startService(Intent(ctx, TarefaImportar::class.java))
      } catch (e: Exception) {
        // Android não deixou iniciar agora (economia de bateria): fica para quando o app abrir
      }
    }
  }
}
