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

  it('合辑：显示 7 个章节跳转按钮 + 6 张片目缩略图 + 上一部 / 下一部', () => {
    const html = renderToStaticMarkup(
      <GalleryFilmPlayer open filmId="showreel" onFilm={noop} onClose={noop} currentAssetId="docking-collar" />,
    )
    expect(html).toContain('data-testid="showreel-chapters"')
    expect((html.match(/aria-label="章节跳转：/g) ?? []).length).toBe(7)
    expect(html).toContain('aria-label="章节跳转：片头"')
    expect(html).toContain('aria-label="章节跳转：02 试车台点火"')
    expect(html).toContain('aria-label="章节跳转：片尾"')
    // 6 张片目缩略图（rail 内 <img>）+ 6 个片目按钮 + 7 个章节按钮的 aria-pressed
    expect((html.match(/<img /g) ?? []).length).toBe(6)
    expect((html.match(/aria-pressed=/g) ?? []).length).toBe(6 + 7)
    expect(html).toContain('aria-label="上一部短片"')
    expect(html).toContain('aria-label="下一部短片"')
  })

  it('单场景短片：不显示章节跳转条，片目缩略图仍在', () => {
    const html = renderToStaticMarkup(
      <GalleryFilmPlayer open filmId="engine-nozzle" onFilm={noop} onClose={noop} currentAssetId="docking-collar" />,
    )
    expect(html).not.toContain('data-testid="showreel-chapters"')
    expect(html).not.toContain('章节跳转：')
    expect((html.match(/<img /g) ?? []).length).toBe(6)
    expect((html.match(/aria-pressed=/g) ?? []).length).toBe(6)
  })

  it('未知片目 id 回退合辑 showreel', () => {
    const html = renderToStaticMarkup(
      <GalleryFilmPlayer open filmId="does-not-exist" onFilm={noop} onClose={noop} currentAssetId="docking-collar" />,
    )
    expect(html).toContain('/showcase/motion/showreel.mp4')
  })
})