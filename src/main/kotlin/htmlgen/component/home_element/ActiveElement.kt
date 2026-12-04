package htmlgen.component.home_element

import buildsystem.CodeHighlighter
import content.ResolvedContent
import htmlgen.ImageAssets
import htmlgen.component.translationLines
import htmlgen.page.ArticleContent
import kotlinx.html.*
import routing.PageContext

class ActiveElement(val record: ResolvedContent, private val images: ImageAssets,
    private val context: PageContext, private val highlighter: CodeHighlighter) : HomeElement {
    override fun DIV.show(imageLoading: ImgLoading) {
        classes += "active_element"
        id = "active-${record.bundle.key.id}"
        div("page_content") {
            lang = record.variant.localeTag
            with(ArticleContent(record.variant.markdown, record.variant.sourcePath, images, highlighter, imageLoading,
                linkResolver = { context.routes.resolveLink(record.variant.sourcePath, it, context.locale) },
                componentTitle = context.text("article.componentTitle"))) { showPostContent() }
        }
        translationLines(record, context, "active")
    }
    override fun getDate() = record.date
}
