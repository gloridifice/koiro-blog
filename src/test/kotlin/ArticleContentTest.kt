import buildsystem.CodeHighlighter
import htmlgen.ImageAssets
import htmlgen.page.ArticleContent
import kotlinx.html.div
import kotlinx.html.stream.createHTML
import org.jsoup.Jsoup
import org.w3c.dom.Element
import java.awt.image.BufferedImage
import java.nio.file.Files
import java.nio.file.Path
import javax.imageio.ImageIO
import javax.xml.parsers.DocumentBuilderFactory
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class ArticleContentTest {
    private fun renderHtml(markdown: String, root: Path = Path.of(".").toAbsolutePath()): String = CodeHighlighter().use { highlighter ->
        val article = ArticleContent(markdown, root.resolve("post.md"), ImageAssets(root, root.resolve("output")), highlighter)
        createHTML(prettyPrint = false).div {
            with(article) { showPostContent() }
        }
    }

    private fun render(markdown: String): Element =
        DocumentBuilderFactory.newInstance().newDocumentBuilder()
            .parse(renderHtml(markdown).byteInputStream()).documentElement

    @Test
    fun `only consecutive image paragraphs in the same block form a gallery`() {
        data class Case(val markdown: String, val galleries: List<List<String>>, val locations: List<String>)
        val a = "![a](a.png)"
        val b = "![b](b.png)"
        val cases = listOf(
            Case("$a\n\n$b", listOf(listOf("a", "b")), listOf(".stack-container img")),
            Case("$a $b", listOf(listOf("a", "b")), listOf(".stack-container img")),
            Case("$a\n\n正文\n\n$b", emptyList(), listOf("div > .image_wrapper img")),
            Case("$a\n\n# 标题\n\n$b", emptyList(), listOf("div > .image_wrapper img")),
            Case("- 问题\n\n    $a\n\n    [说明](https://example.com)\n\n- 其他问题\n\n正文\n\n$b",
                emptyList(), listOf("ul img[alt=a]", "div > .image_wrapper img[alt=b]")),
            Case("- $a\n\n- $b", emptyList(), listOf("li:first-child img[alt=a]", "li:last-child img[alt=b]")),
            Case("> $a\n>\n> $b\n\n$a", listOf(listOf("a", "b")),
                listOf("blockquote .stack-container img", "div > .image_wrapper img[alt=a]")),
            Case("前文 $a 后文\n\n$b", emptyList(), listOf("p img[alt=a]", "div > .image_wrapper img[alt=b]"))
        )
        val root = Files.createTempDirectory("article-images")
        try {
            for (name in listOf("a", "b")) {
                ImageIO.write(BufferedImage(2, 2, BufferedImage.TYPE_INT_RGB), "png", root.resolve("$name.png").toFile())
            }
            for (case in cases) {
                val doc = Jsoup.parseBodyFragment(renderHtml(case.markdown, root))
                assertEquals(case.markdown.count { it == '!' }, doc.select("img").size, case.markdown)
                assertEquals(case.galleries, doc.select(".stack-container").map { gallery ->
                    gallery.select("img").map { it.attr("alt") }
                }, case.markdown)
                for (selector in case.locations) {
                    assertTrue(doc.select(selector).isNotEmpty(), "${case.markdown}: $selector")
                }
                if (case.markdown.startsWith("前文")) {
                    assertEquals("前文 <img> 后文", doc.selectFirst("p")!!.childNodes().joinToString("") {
                        if (it.nodeName() == "img") "<img>" else it.toString()
                    })
                }
            }
        } finally {
            root.toFile().deleteRecursively()
        }
    }

    @Test
    fun `angle bracket local image destinations resolve filenames with spaces`() {
        val root = Files.createTempDirectory("article-image-destinations")
        try {
            val svg = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"2\" height=\"2\"/>"
            Files.writeString(root.resolve("image with spaces.svg"), svg)
            val cases = listOf(
                "![local](<image with spaces.svg>)",
                "Before ![local](<image with spaces.svg>) after",
                "![local](image%20with%20spaces.svg)",
                "![local][image]\n\n[image]: <image%20with%20spaces.svg>"
            )
            for (markdown in cases) {
                val doc = Jsoup.parseBodyFragment(renderHtml(markdown, root))
                val image = kotlin.test.assertNotNull(doc.selectFirst("img"), "$markdown: ${doc.body().html()}")
                assertEquals("/images/content/image with spaces.svg", image.attr("src"), markdown)
                assertEquals("local", image.attr("alt"), markdown)
                assertEquals(svg, Files.readString(root.resolve("output/images/content/image with spaces.svg")))
            }
        } finally { root.toFile().deleteRecursively() }
    }

    @Test
    fun `text links select icons by URL host without changing their content`() {
        val destinations = listOf(
            "https://github.com/user/repo" to "github",
            "HTTP://GITHUB.COM/user" to "github",
            "//www.github.com/user" to "github",
            "https://github.com:443/user" to "github",
            "https://github.com.evil.example/" to "link",
            "https://github.com@evil.example/" to "link",
            "https://example.com/?url=github.com" to "link",
            "https://someone.github.io/" to "link",
            "https://gist.github.com/user" to "link",
            "#section" to "link",
            "mailto:hello@github.com" to "link",
            "https://[invalid" to "link"
        )
        for ((url, icon) in destinations) {
            val link = Jsoup.parseBodyFragment(renderHtml("[**项目**源码]($url)")).selectFirst("a")!!
            assertEquals(url, link.attr("href"))
            assertEquals(icon, link.attr("data-link-icon"), url)
            assertEquals("项目源码", link.text())
            assertEquals("<strong>项目</strong>源码", link.html())
        }
        val doc = Jsoup.parseBodyFragment(renderHtml("""
            [引用][repo] [repo] <https://github.com/user>

            [![封面](https://example.com/a.png)](https://github.com/user)

            [![封面](https://example.com/a.png)说明](https://github.com/user)

            [repo]: https://github.com/user
        """.trimIndent()))
        assertEquals(listOf("github", "github", "github", "", "github"),
            doc.select("a").map { it.attr("data-link-icon") })
    }

    @Test
    fun `bare HTTP links render inline across prose without changing code or existing links`() {
        val url = "https://github.com/user/repo_name?q=one&other=two#section"
        val cases = listOf(
            "See $url, then http://example.com/path." to "p",
            "# $url" to "h1",
            "- $url" to "li",
            "> $url" to "blockquote",
            "| Link |\n| --- |\n| $url |" to "td",
            "**$url**" to "strong"
        )
        for ((markdown, container) in cases) {
            val doc = Jsoup.parseBodyFragment(renderHtml(markdown))
            val links = doc.select("a")
            val expected = if (markdown.startsWith("See")) listOf(url, "http://example.com/path") else listOf(url)
            assertEquals(expected, links.map { it.attr("href") }, markdown)
            assertEquals(expected, links.map { it.text() }, markdown)
            assertEquals(expected.size, doc.select("$container a.link").size, markdown)
            assertEquals("github", links.first()!!.attr("data-link-icon"), markdown)
            if (markdown.startsWith("See")) assertEquals("See $url, then http://example.com/path.", doc.text())
        }
        val markdown = """
            `$url`

            ```text
            http://example.com/fenced
            ```

                https://example.com/indented

            [$url](https://example.com/explicit) [reference][target] <https://example.com/angle>

            www.example.com ftp://example.com hello@example.com

            [target]: https://example.com/reference
        """.trimIndent()
        val doc = Jsoup.parseBodyFragment(renderHtml(markdown))
        assertEquals(listOf("https://example.com/explicit", "https://example.com/reference", "https://example.com/angle"),
            doc.select("a").map { it.attr("href") })
        assertEquals(listOf(url, "http://example.com/fenced", "    https://example.com/indented"),
            doc.select("code").map { it.wholeText() })
        assertTrue(doc.select("code a, a a").isEmpty())
        assertEquals(url, doc.selectFirst("a")!!.text())
        assertTrue(doc.text().contains("www.example.com ftp://example.com hello@example.com"))
    }

    @Test
    fun `literal bracket expressions are not broken links and reference definitions provide real destinations`() {
        val doc = render("[0, 1] and [优先] and [reference][target]\n\n[target]: https://example.com/resource")
        val links = doc.getElementsByTagName("a")
        assertEquals(1, links.length)
        assertEquals("https://example.com/resource", (links.item(0) as Element).getAttribute("href"))
        assertEquals("[0, 1] and [优先] and reference", doc.getElementsByTagName("p").item(0).textContent)
    }

    @Test
    fun `inline formatting removes only matched delimiters and preserves nesting`() {
        data class Case(val markdown: String, val text: String, val tags: List<String>)
        val cases = listOf(
            Case("**加粗**", "加粗", listOf("strong")),
            Case("__加粗__", "加粗", listOf("strong")),
            Case("*斜体*", "斜体", listOf("em")),
            Case("_斜体_", "斜体", listOf("em")),
            Case("~~删除线~~", "删除线", listOf("del")),
            Case("***粗斜体***", "粗斜体", listOf("em", "strong")),
            Case("**加粗 *斜体* 和 ~~删除线~~**", "加粗 斜体 和 删除线", listOf("strong", "em", "del")),
            Case("**a * b**", "a * b", listOf("strong")),
            Case("*a ** b*", "a ** b", listOf("em")),
            Case("~~a ~ b~~", "a ~ b", listOf("del")),
            Case("未闭合 ** 和 * 与 ~~", "未闭合 ** 和 * 与 ~~", emptyList()),
            Case("snake_case 和 a_b_c", "snake_case 和 a_b_c", emptyList())
        )
        for (case in cases) {
            val element = render(case.markdown).getElementsByTagName("p").item(0) as Element
            assertEquals(case.text, element.textContent, case.markdown)
            val tags = element.getElementsByTagName("*")
            assertEquals(case.tags.sorted(), (0 until tags.length).map { tags.item(it).nodeName }.sorted(), case.markdown)
        }
    }

    @Test
    fun `inline formatting is rendered in headings lists quotes tables and links`() {
        val content = "**加粗** *斜体* ~~删除线~~"
        val cases = listOf(
            content to "p",
            "# $content" to "h1",
            "#### $content" to "h4",
            "$content\n======" to "h1",
            "- $content" to "li",
            "1. $content" to "li",
            "> $content" to "blockquote",
            "| $content |\n| --- |\n| body |" to "td",
            "[$content](https://example.com)" to "a"
        )
        for ((markdown, tag) in cases) {
            val element = render(markdown).getElementsByTagName(tag).item(0) as Element
            assertEquals("加粗 斜体 删除线", element.textContent.trim(), markdown)
            for (inlineTag in listOf("strong", "em", "del")) {
                assertEquals(1, element.getElementsByTagName(inlineTag).length, markdown)
            }
            if (tag == "a") assertEquals("https://example.com", element.getAttribute("href"))
        }
    }

    @Test
    fun `HTML blocks do not swallow subsequent Markdown with Windows or Unix line endings`() {
        val markdown = """
            <aside>文章说明</aside>

            # **正文标题**

            **加粗** *斜体* ~~删除线~~

            ```rust
            let value = "<b>**literal**</b>";
            let next = value;
            ```

            ## 后续章节

            最后一个段落。
        """.trimIndent()
        for (lineEnding in listOf("\r\n", "\n", "\r")) {
            val element = render(markdown.replace("\n", lineEnding))
            val context = "lineEnding=${lineEnding.toByteArray().toList()}"
            assertEquals(1, element.getElementsByTagName("aside").length, context)
            assertEquals(1, element.getElementsByTagName("h1").length, context)
            assertEquals("正文标题", element.getElementsByTagName("h1").item(0).textContent, context)
            assertEquals(1, element.getElementsByTagName("h2").length, context)
            assertEquals(2, element.getElementsByTagName("strong").length, context)
            assertEquals(1, element.getElementsByTagName("em").length, context)
            assertEquals(1, element.getElementsByTagName("del").length, context)
            val code = element.getElementsByTagName("pre").item(0) as Element
            assertEquals("let value = \"<b>**literal**</b>\";\nlet next = value;", code.textContent, context)
            assertEquals(0, code.getElementsByTagName("b").length, context)
            assertEquals("最后一个段落。", element.getElementsByTagName("p").item(1).textContent, context)
        }
    }

    @Test
    fun `math preserves TeX before Markdown formatting in paragraphs lists tables and quotes`() {
        val inline = "N_{previous} + \\frac{a_i}{b_j}"
        val display = "(hu)_i = (hu)_j + P_{left}-P_{right}"
        val cases = listOf(
            "浓度 \$$inline\$。\n\n\$\$$display\$\$",
            "- 浓度 \$$inline\$\n\n  \$\$$display\$\$",
            "> 浓度 \$$inline\$\n> \$\$\n> $display\n> \$\$\n> 结束",
            "| 浓度 |\n| --- |\n| \$$inline\$ |\n\n\$\$$display\$\$"
        )
        for (markdown in cases) {
            val doc = Jsoup.parseBodyFragment(renderHtml(markdown))
            assertEquals(listOf(inline), doc.select(".inline_math").map { it.wholeText() }, markdown)
            assertEquals(listOf(display), doc.select(".equation").map { it.wholeText() }, markdown)
            assertTrue(doc.select("em, strong").isEmpty(), markdown)
        }
        val literal = "`\$$inline\$`\n\n```text\n\$\$$display\$\$\n```\n\n\\\$escaped\\\$"
        val doc = Jsoup.parseBodyFragment(renderHtml(literal))
        assertTrue(doc.select(".inline_math, .equation").isEmpty())
        assertEquals(listOf("\$$inline\$", "\$\$$display\$\$"), doc.select("code").map { it.wholeText() })
    }

    @Test
    fun `multiline quotes omit syntax markers but retain literal greater than signs`() {
        val doc = Jsoup.parseBodyFragment(renderHtml("> 第一行\n> 第二行 > 正文\n>\n> > 嵌套引用\n> > 下一行"))
        assertEquals("第一行 第二行 > 正文", doc.selectFirst("blockquote > p")!!.text())
        assertEquals("嵌套引用 下一行", doc.selectFirst("blockquote blockquote")!!.text())
    }

    @Test
    fun `only separate html and component markers enable sandboxed components`() {
        for (marker in listOf("html component", "component html", "html   component", "html component extra",
            "html", "component", "html mycomponent", "htmlcomponent", "javascript component")) {
            val doc = Jsoup.parseBodyFragment(renderHtml("```$marker\n<button>Run &amp; play</button>\n```"))
            val enabled = marker in listOf("html component", "component html", "html   component", "html component extra")
            assertEquals(if (enabled) 1 else 0, doc.select("iframe").size, marker)
            assertEquals(if (enabled) 0 else 1, doc.select("pre code").size, marker)
            assertEquals(0, doc.select("button, script, style").size, "Component must not leak into host: $marker")
            if (enabled) {
                val frame = doc.selectFirst("iframe")!!
                assertEquals("allow-scripts", frame.attr("sandbox"))
                assertTrue(frame.attr("title").isNotBlank())
                assertEquals("Run & play", Jsoup.parse(frame.attr("srcdoc")).selectFirst("button")!!.text())
            }
        }
    }

    @Test
    fun `component documents preserve script whitespace and resolve package assets`() {
        val root = Files.createTempDirectory("article-component")
        try {
            Files.writeString(root.resolve("demo.svg"), "<svg xmlns=\"http://www.w3.org/2000/svg\"/>")
            val script = "const value = `first\n\n\tlast`;\n\ndocument.querySelector('button').textContent = value;"
            val source = "<!doctype html>\n<html><head><title>Demo &amp; test</title>" +
                "<style>button { color: red; }</style></head>\n<body>\n" +
                "<img src=\"demo.svg\"><button></button>\n<script>$script</script>\n</body></html>"
            val fenced = "```html component\n$source\n```"
            val contexts = listOf(fenced, fenced.prependIndent("> "), "- Item\n\n" + fenced.prependIndent("    "))
            for (newline in listOf("\n", "\r\n")) for (context in contexts) {
                val doc = Jsoup.parseBodyFragment(renderHtml(("$context\n\nAfter").replace("\n", newline), root))
                val frame = doc.selectFirst("iframe")!!
                val component = Jsoup.parse(frame.attr("srcdoc"))
                assertEquals("Demo & test", frame.attr("title"))
                assertEquals(script, component.selectFirst("script:not([src])")!!.data())
                assertEquals("button { color: red; }", component.select("style").last()!!.data())
                val image = component.selectFirst("img")!!.attr("src")
                assertTrue(image.startsWith("/images/content/"), image)
                assertTrue(Files.isRegularFile(root.resolve("output").resolve(image.removePrefix("/"))))
                assertEquals("After", doc.select("p").last()!!.text())
            }
        } finally { root.toFile().deleteRecursively() }
    }

    @Test
    fun `code spans preserve literal markup and backticks while normalizing padding`() {
        val cases = listOf(
            "`**加粗** *斜体* ~~删除线~~`" to "**加粗** *斜体* ~~删除线~~",
            "`` `tick` ``" to "`tick`",
            "`` a  b ``" to "a  b",
            "`   `" to "   ",
            "`a\nb`" to "a b",
            "`<b>&</b>`" to "<b>&</b>"
        )
        for ((markdown, expected) in cases) {
            val element = render(markdown).getElementsByTagName("code").item(0) as Element
            assertEquals(expected, element.textContent, markdown)
            assertEquals(0, element.getElementsByTagName("*").length, markdown)
        }
    }
}
