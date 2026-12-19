/// <reference types="node" />
import { describe, expect, it } from 'vitest'
import { existsSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { GALLERY_ASSETS } from '../../three/gallery-assets'
import {
  GALLERY_FILMS,
  GALLERY_SHOWREEL_CHAPTERS,
  GALLERY_SHOWREEL_ID,
  findGalleryFilm,
  isGalleryFilmId,
  showreelChapterAt,
} from '../galleryFilms'

describe('建模展示馆 · 场景短片放映厅片目（阶段 AA）', () => {
  it('6 部片目：首部为 23 s 合辑 showreel，其后 5 部与展品清单一一对应', () => {
    expect(GALLERY_FILMS).toHaveLength(1 + GALLERY_ASSETS.length)
    expect(GALLERY_FILMS[0].id).toBe(GALLERY_SHOWREEL_ID)
    expect(GALLERY_FILMS[0].assetId).toBeNull()
    expect(GALLERY_FILMS[0].durationSec).toBe(23)
    expect(GALLERY_FILMS.slice(1).map((f) => f.id)).toEqual(GALLERY_ASSETS.map((a) => a.id))
    GALLERY_FILMS.slice(1).forEach((f, i) => {
      expect(f.assetId).toBe(GALLERY_ASSETS[i].id)
      expect(f.durationSec).toBe(4)
      expect(f.no).toBe(String(i + 1).padStart(2, '0'))
      expect(f.accent).toBe(GALLERY_ASSETS[i].color)
    })
  })

  it('片目 id 唯一；isGalleryFilmId 只认已注册片目；findGalleryFilm 未知 id 回退合辑', () => {
    const ids = GALLERY_FILMS.map((f) => f.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(isGalleryFilmId('showreel')).toBe(true)
    expect(isGalleryFilmId('nav-beacon')).toBe(true)
    expect(isGalleryFilmId('unknown')).toBe(false)
    expect(isGalleryFilmId(null)).toBe(false)
    expect(findGalleryFilm('habitat-module').id).toBe('habitat-module')
    expect(findGalleryFilm('unknown').id).toBe(GALLERY_SHOWREEL_ID)
    expect(findGalleryFilm(undefined).id).toBe(GALLERY_SHOWREEL_ID)
  })

  it('合辑章节时间点（阶段 AB）：7 段单调递增，覆盖片头 / 5 场景 / 片尾，与展品顺序一致', () => {
    expect(GALLERY_SHOWREEL_CHAPTERS).toHaveLength(7)
    expect(GALLERY_SHOWREEL_CHAPTERS.map((c) => c.t)).toEqual([0, 3, 6.5, 10, 13.5, 17, 20.5])
    const ts = GALLERY_SHOWREEL_CHAPTERS.map((c) => c.t)
    for (let i = 1; i < ts.length; i++) expect(ts[i]).toBeGreaterThan(ts[i - 1])
    expect(ts[ts.length - 1]).toBeLessThan(GALLERY_FILMS[0].durationSec)
    expect(GALLERY_SHOWREEL_CHAPTERS[0].id).toBe('title')
    expect(GALLERY_SHOWREEL_CHAPTERS[6].id).toBe('outro')
    expect(GALLERY_SHOWREEL_CHAPTERS.slice(1, 6).map((c) => c.id)).toEqual(GALLERY_ASSETS.map((a) => a.id))
    // 每个场景章节的跳转点都必须落在合辑中对应片目之后（单场景 4 s 片长 + xfade 0.5 s 递推）
    GALLERY_SHOWREEL_CHAPTERS.slice(1, 6).forEach((c, i) => {
      const film = GALLERY_FILMS.find((f) => f.id === c.id)
      expect(film?.assetId).toBe(c.id)
      expect(c.t).toBeGreaterThanOrEqual(2.5 + i * 3.5)
    })
  })

  it('showreelChapterAt：按播放时间落到对应章节（含边界）', () => {
    expect(showreelChapterAt(0)).toBe(0)
    expect(showreelChapterAt(2.9)).toBe(0)
    expect(showreelChapterAt(3.0)).toBe(1)
    expect(showreelChapterAt(6.4)).toBe(1)
    expect(showreelChapterAt(6.5)).toBe(2)
    expect(showreelChapterAt(8.0)).toBe(2)
    expect(showreelChapterAt(12.0)).toBe(3)
    expect(showreelChapterAt(15.0)).toBe(4)
    expect(showreelChapterAt(19.9)).toBe(5)
    expect(showreelChapterAt(20.5)).toBe(6)
    expect(showreelChapterAt(22.99)).toBe(6)
    expect(showreelChapterAt(-1)).toBe(0)
  })

  it('每部片目的片源（public/showcase/motion/*.mp4）与海报（public/showcase/posters/*.jpg）镜像均存在', () => {
    for (const f of GALLERY_FILMS) {
      expect(f.src).toBe(`/showcase/motion/${f.id}.mp4`)
      expect(f.poster).toBe(`/showcase/posters/${f.id}.jpg`)
      for (const rel of [f.src, f.poster]) {
        const abs = resolve(process.cwd(), 'public', rel.slice(1))
        expect(existsSync(abs), `${rel} 应存在`).toBe(true)
        expect(statSync(abs).size).toBeGreaterThan(10_000)
      }
    }
  })
})