/// <reference types="node" />
import { describe, expect, it } from 'vitest'
import { existsSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { GALLERY_ASSETS } from '../../three/gallery-assets'
import {
  GALLERY_FILMS,
  GALLERY_SHOWREEL_ID,
  findGalleryFilm,
  isGalleryFilmId,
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