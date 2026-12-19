import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import GalleryFilmPlayer from '../GalleryFilmPlayer'

const noop = () => {}

describe('场景短片放映厅弹层（SSR 语义，阶段 AA）', () => {
  it('关闭态不渲染', () => {
    const html = renderToStaticMarkup(
      <GalleryFilmPlayer open={false} filmId="showreel" onFilm={noop} onClose={noop} currentAssetId="docking-collar" />,
    )
    expect(html).toBe('')
  })

  it('打开态：dialog 语义 + 当前片目 video 源 / 海报 + 6 个片目切换按钮', () => {
    const html = renderToStaticMarkup(
      <GalleryFilmPlayer open filmId="engine-nozzle" onFilm={noop} onClose={noop} currentAssetId="docking-collar" />,
    )
    expect(html).toContain('data-testid="gallery-film-player"')
    expect(html).toContain('role="dialog"')
    expect(html).toContain('aria-modal="true"')
    expect(html).toContain('aria-label="场景短片放映厅"')
    expect(html).toContain('/showcase/motion/engine-nozzle.mp4')
    expect(html).toContain('/showcase/posters/engine-nozzle.jpg')
    expect(html).toContain('当前展品')
    expect((html.match(/aria-pressed=/g) ?? []).length).toBe(6)
    expect(html).toContain('aria-label="关闭场景短片放映厅"')
  })

  it('未知片目 id 回退合辑 showreel', () => {
    const html = renderToStaticMarkup(
      <GalleryFilmPlayer open filmId="does-not-exist" onFilm={noop} onClose={noop} currentAssetId="docking-collar" />,
    )
    expect(html).toContain('/showcase/motion/showreel.mp4')
  })
})