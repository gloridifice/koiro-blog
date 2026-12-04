package buildsystem

import kotlinx.serialization.json.*
import java.nio.file.Path
import kotlin.io.path.readText

/** One lazily started Node process per site build. Requests and replies are single UTF-8 JSON lines. */
class CodeHighlighter : AutoCloseable {
    private val worker = lazy { Worker() }
    val version by lazy {
        fingerprint(*listOf("scripts/highlight-code.mjs", "scripts/highlight-worker.mjs", "package-lock.json")
            .map { Path.of(it).readText() }.toTypedArray())
    }

    fun highlight(source: String, language: String, file: Path): String {
        if (source.isEmpty()) return ""
        try {
            return worker.value.request(source, language)
        } catch (e: Exception) {
            throw IllegalStateException("$file: could not highlight ${language.ifEmpty { "unlabelled" }} code", e)
        }
    }

    override fun close() { if (worker.isInitialized()) worker.value.close() }

    private class Worker : AutoCloseable {
        private val process = ProcessBuilder("node", "scripts/highlight-worker.mjs")
            .redirectError(ProcessBuilder.Redirect.INHERIT).start()
        private val input = process.outputWriter(Charsets.UTF_8)
        private val output = process.inputReader(Charsets.UTF_8)

        fun request(source: String, language: String): String {
            input.write(buildJsonObject { put("source", source); put("language", language) }.toString())
            input.newLine()
            input.flush()
            val line = output.readLine() ?: error("No reply from code highlighter. See worker error above.")
            return Json.parseToJsonElement(line).jsonPrimitive.content
        }

        override fun close() {
            try {
                input.close()
                check(process.waitFor() == 0) { "Code highlighting worker failed" }
            } finally {
                output.close()
                process.destroy()
            }
        }
    }
}
