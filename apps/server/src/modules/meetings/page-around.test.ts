import { describe, expect, it } from 'vitest';
import { pageAround } from './page-around.js';

describe('pageAround', () => {
  it('keeps everything on one page when it fits', () => {
    expect(pageAround(8, 8, 5)).toEqual({ page: 0, pages: 1, start: 0, end: 8 });
    expect(pageAround(0, 8, 0)).toEqual({ page: 0, pages: 1, start: 0, end: 0 });
    expect(pageAround(8, 8, 5, 3).page).toBe(0);
  });

  it('opens on the page that starts at the anchor, after a shorter first page', () => {
    expect(pageAround(29, 8, 21)).toEqual({ page: 3, pages: 4, start: 21, end: 29 });
    expect(pageAround(29, 8, 21, 0)).toMatchObject({ start: 0, end: 5 });
    expect(pageAround(29, 8, 21, 1)).toMatchObject({ start: 5, end: 13 });
    expect(pageAround(29, 8, 21, 2)).toMatchObject({ start: 13, end: 21 });
  });

  it('fills the opening page when fewer items follow the anchor', () => {
    expect(pageAround(11, 8, 7)).toEqual({ page: 1, pages: 2, start: 3, end: 11 });
    expect(pageAround(11, 8, 7, 0)).toMatchObject({ start: 0, end: 3 });
  });

  it('an anchor past the end opens the last full page; an anchor at 0 is plain paging', () => {
    expect(pageAround(16, 8, 16)).toEqual({ page: 1, pages: 2, start: 8, end: 16 });
    expect(pageAround(20, 8, 0)).toEqual({ page: 0, pages: 3, start: 0, end: 8 });
    expect(pageAround(20, 8, 0, 2)).toMatchObject({ start: 16, end: 20 });
  });

  it('may end on a shorter last page', () => {
    expect(pageAround(20, 8, 10)).toEqual({ page: 2, pages: 4, start: 10, end: 18 });
    expect(pageAround(20, 8, 10, 3)).toMatchObject({ start: 18, end: 20 });
  });

  it('clamps a page out of range', () => {
    expect(pageAround(29, 8, 21, 99).page).toBe(3);
    expect(pageAround(29, 8, 21, -1).page).toBe(0);
  });
});
