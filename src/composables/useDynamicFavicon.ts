import { watch, type Ref } from 'vue'
import { renderFaviconDataUrl, type LogoIconId } from '@/lib/logoArt'

/** Favicon SVG com a figura da frente; só regrava o `href` quando o ícone muda (o .ico fica de fallback). */
export function useDynamicFavicon(icon: Ref<LogoIconId>): void {
  let link: HTMLLinkElement | null = null
  watch(icon, (id) => {
    if (!link) {
      link = document.querySelector<HTMLLinkElement>('link[rel="icon"][type="image/svg+xml"]')
      if (!link) {
        link = document.createElement('link')
        link.rel = 'icon'
        link.type = 'image/svg+xml'
        document.head.appendChild(link)
      }
    }
    link.href = renderFaviconDataUrl(id)
  }, { immediate: true })
}
