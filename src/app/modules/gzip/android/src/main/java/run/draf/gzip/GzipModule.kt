package run.draf.gzip

import android.net.Uri
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.IOException
import java.util.zip.GZIPInputStream

/** The package for zips cannot unpack a file that is only compressed with gzip. */
class GzipModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("DrafGzip")

    // Asynchronous, so not on the thread of the screen. A small file can unpack to an endless one, so it stops at the limit.
    AsyncFunction("unpack") { source: String, target: String, maxBytes: Double ->
      GZIPInputStream(fileOf(source).inputStream().buffered()).use { input ->
        fileOf(target).outputStream().use { output ->
          val buffer = ByteArray(64 * 1024)
          var total = 0L
          while (true) {
            val count = input.read(buffer)
            if (count < 0) break
            total += count
            if (total > maxBytes) throw IOException("too_large")
            output.write(buffer, 0, count)
          }
        }
      }
    }
  }

  private fun fileOf(uri: String) = File(requireNotNull(Uri.parse(uri).path))
}
