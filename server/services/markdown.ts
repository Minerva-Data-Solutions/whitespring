// Markdown → safe HTML for text that reaches the client portal (updates, comments). Raw HTML is escaped, images are
// disabled (no remote trackers), only http(s)/mailto links survive and they open with noopener/noreferrer/nofollow.
import MarkdownIt from 'markdown-it'

const md = new MarkdownIt({ html: false, linkify: true, breaks: true, typographer: false })
md.disable(['image'])
md.validateLink = url => /^(https?:|mailto:)/i.test(url.trim())

const defaultLinkOpen = md.renderer.rules.link_open ?? ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options))
md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  tokens[idx]!.attrSet('rel', 'noopener noreferrer nofollow')
  tokens[idx]!.attrSet('target', '_blank')
  return defaultLinkOpen(tokens, idx, options, env, self)
}

export function renderMarkdown(source: string) {
  return md.render(source)
}
