import { Fragment } from 'react';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { SortSelect } from '../../components/SortSelect';
import { css } from '../../lib/css';
import type { GradeView } from './grade.view';

/** Topic detail (the user) or 1on1 list (other members), next to the radar and "Nguyên tắc chung". */
export function GradeDetailSection({ v }: { v: GradeView }) {
  return (
    <div style={css('display: flex; flex-wrap: wrap; gap: 20px; align-items: flex-start')}>
      {v.isMe && (
        <>
          <aside
            aria-labelledby="topic-title"
            style={css(
              'flex: 3 1 540px; min-width: 0; background: linear-gradient(180deg, #171A22 0%, #14161D 100%); border: 1px solid #262A33; border-radius: 14px; padding: 18px; display: flex; flex-direction: column; gap: 16px; box-shadow: 0 16px 40px -30px rgba(0,0,0,0.9)',
            )}
          >
            <div style={css('display: flex; align-items: flex-start; gap: 14px')}>
              <span style={css(v.detail.badgeStyle)}>
                <span style={css(v.detail.numStyle)}>{v.detail.curNum}</span>
              </span>
              <div style={css('flex: 1; min-width: 0')}>
                <div
                  style={css(
                    'font-size: 11px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #8A93A2',
                  )}
                >
                  {v.tabName} · Topic #{v.detail.idx} · mục tiêu {v.detail.target}
                </div>
                <h2 id="topic-title" style={css('margin: 4px 0 0; font-size: 20px; font-weight: 700')}>
                  {v.detail.name}
                </h2>
                <p style={css('margin: 6px 0 0; font-size: 13px; color: #A0A8B6; line-height: 1.55')}>
                  {v.detail.desc}
                </p>
              </div>
            </div>
            {v.detail.hasProp && (
              <>
                <div
                  style={css(
                    'background: linear-gradient(180deg, rgba(155,140,255,0.10) 0%, rgba(155,140,255,0.03) 100%), #15171E; border: 1px solid rgba(179,166,255,0.55); border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px',
                  )}
                >
                  <div style={css('display: flex; align-items: center; gap: 8px; flex-wrap: wrap')}>
                    <span
                      style={css('font-size: 11px; font-weight: 700; letter-spacing: 0.06em; color: #C9B8FF')}
                    >
                      AGENT ĐỀ XUẤT
                    </span>
                    <span
                      style={css(
                        "font-size: 18px; font-weight: 700; font-family: 'JetBrains Mono', monospace",
                      )}
                    >
                      {v.detail.propScore}/5
                    </span>
                    <span style={css('font-size: 11px; color: #A0A8B6')}>độ tin cậy {v.detail.propConf}</span>
                  </div>
                  <div style={css('font-size: 13px; color: #C9CED8; line-height: 1.5')}>
                    {v.detail.propReason}
                  </div>
                  <div style={css('display: flex; gap: 8px')}>
                    <button
                      type="button"
                      onClick={v.detail.accept}
                      style={css(
                        'height: 34px; padding: 0 12px; border-radius: 8px; background: #B3A6FF; border: 0; color: #0B0D11; font: inherit; font-size: 12px; font-weight: 700; cursor: pointer',
                      )}
                    >
                      Chấp nhận
                    </button>
                    <button
                      type="button"
                      onClick={v.detail.dismiss}
                      style={css(
                        'height: 34px; padding: 0 12px; border-radius: 8px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 12px; cursor: pointer',
                      )}
                    >
                      Giữ điểm hiện tại
                    </button>
                  </div>
                </div>
              </>
            )}
            <div style={css('display: flex; flex-direction: column; gap: 14px')}>
              {v.detail.groups.map((gr, i13) => (
                <Fragment key={i13}>
                  <div style={css('display: flex; flex-direction: column; gap: 8px')}>
                    <div style={css('display: flex; align-items: center; gap: 8px')}>
                      <span style={css(gr.chipStyle)}>{gr.level}</span>
                      <span style={css('font-size: 12px; color: #A0A8B6')}>{gr.rel}</span>
                      <span
                        style={css(
                          "margin-left: auto; font-size: 12px; font-family: 'JetBrains Mono', monospace; color: #C9CED8",
                        )}
                      >
                        {gr.met}
                      </span>
                    </div>
                    {gr.reqs.map((rq, i14) => (
                      <Fragment key={i14}>
                        <div style={css(rq.cardStyle)}>
                          <div style={css('display: flex; align-items: flex-start; gap: 10px')}>
                            <span style={css(rq.pillStyle)}>{rq.statusLabel}</span>
                            <span style={css('flex: 1; font-size: 13px; line-height: 1.5')}>{rq.text}</span>
                          </div>
                          {rq.hasSummary && (
                            <>
                              <div style={css(rq.summaryBoxStyle)}>
                                <div style={css(rq.summaryLabelStyle)}>{rq.summaryLabel}</div>
                                {rq.summary.map((sm, i15) => (
                                  <Fragment key={i15}>
                                    <div style={css('font-size: 13px; line-height: 1.6; color: #E7E9EE')}>
                                      • {sm}
                                    </div>
                                  </Fragment>
                                ))}
                              </div>
                            </>
                          )}
                          {rq.hasEv && (
                            <>
                              <div style={css('display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px')}>
                                {rq.evs.map((ev, i16) => (
                                  <Fragment key={i16}>
                                    <button
                                      type="button"
                                      onClick={ev.toggle}
                                      aria-expanded={ev.expanded}
                                      style={css(ev.style)}
                                    >
                                      {ev.file}
                                    </button>
                                  </Fragment>
                                ))}
                              </div>
                            </>
                          )}
                          {rq.hasQuote && (
                            <>
                              <div
                                style={css(
                                  'margin-top: 8px; padding: 8px 10px; border-left: 3px solid #5B9BFF; background: #0D0F13; border-radius: 0 8px 8px 0; font-size: 12px; color: #C9CED8; line-height: 1.5',
                                )}
                              >
                                <span style={css("font-family: 'JetBrains Mono', monospace; color: #8A93A2")}>
                                  {rq.quoteDate} · ý chính
                                </span>
                                <br />“{rq.quote}”
                              </div>
                            </>
                          )}
                          {rq.hasNote && (
                            <div style={css(rq.noteBoxStyle)}>
                              <div
                                style={css(
                                  'display: flex; align-items: center; gap: 8px; margin-bottom: 4px',
                                )}
                              >
                                <span
                                  style={css(
                                    'font-size: 10px; font-weight: 700; letter-spacing: 0.06em; color: #4FD1C5',
                                  )}
                                >
                                  {rq.noteLabel}
                                </span>
                                <button
                                  type="button"
                                  onClick={rq.editNote}
                                  aria-label={rq.editNoteAria}
                                  style={css(
                                    'margin-left: auto; height: 26px; padding: 0 9px; border-radius: 7px; background: transparent; border: 1px solid #2A2F3A; color: #A0A8B6; font: inherit; font-size: 11px; cursor: pointer',
                                  )}
                                >
                                  Sửa
                                </button>
                              </div>
                              {rq.noteLines.map((nl, i3) => (
                                <div
                                  key={i3}
                                  style={css('font-size: 13px; line-height: 1.6; color: #E7E9EE')}
                                >
                                  • {nl}
                                </div>
                              ))}
                            </div>
                          )}
                          {rq.noteEditing && (
                            <div
                              style={css('margin-top: 8px; display: flex; flex-direction: column; gap: 6px')}
                            >
                              <textarea
                                value={rq.noteDraft}
                                onChange={(event) => rq.onNote(event.target.value)}
                                aria-label={rq.noteAria}
                                rows={2}
                                placeholder="Mỗi dòng một ý · VD: Tháng 11 kết nối team mobile và backend để thống nhất API"
                                style={css(
                                  'width: 100%; min-height: 60px; padding: 10px; border-radius: 10px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 12px; line-height: 1.5; resize: vertical; box-sizing: border-box',
                                )}
                              />
                              <button
                                type="button"
                                onClick={rq.closeNote}
                                style={css(
                                  'align-self: flex-start; height: 30px; padding: 0 10px; border-radius: 8px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 12px; cursor: pointer',
                                )}
                              >
                                Xong
                              </button>
                            </div>
                          )}
                          {rq.canAddNote && (
                            <div style={css('display: flex; margin-top: 8px')}>
                              <button
                                type="button"
                                onClick={rq.editNote}
                                aria-label={rq.addNoteAria}
                                style={css(
                                  'height: 28px; padding: 0 10px; border-radius: 8px; background: transparent; border: 1px dashed #343A47; color: #A0A8B6; font: inherit; font-size: 12px; cursor: pointer',
                                )}
                              >
                                + Note cho yêu cầu này
                              </button>
                            </div>
                          )}
                          {rq.canDiscuss && (
                            <>
                              <div style={css('display: flex; gap: 8px; margin-top: 8px')}>
                                <button
                                  type="button"
                                  onClick={rq.openThread}
                                  style={css(
                                    'height: 32px; padding: 0 12px; border-radius: 8px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 12px; cursor: pointer',
                                  )}
                                >
                                  {rq.threadBtn}
                                </button>
                              </div>
                            </>
                          )}
                          {rq.threadOpen && (
                            <>
                              <div
                                style={css(
                                  'margin-top: 10px; display: flex; flex-direction: column; gap: 8px; padding: 10px; border-radius: 10px; background: #0D0F13; border: 1px solid #2A2F3A',
                                )}
                              >
                                {rq.thread.map((tm, i17) => (
                                  <Fragment key={i17}>
                                    <div style={css(tm.style)}>{tm.text}</div>
                                  </Fragment>
                                ))}
                                <div style={css('display: flex; gap: 6px')}>
                                  <input
                                    type="text"
                                    value={v.threadText}
                                    onChange={(event) => v.onThreadText(event.target.value)}
                                    aria-label="Trả lời agent"
                                    placeholder="Mô tả hoạt động liên quan hoặc tên file log…"
                                    style={css(
                                      'flex: 1; min-width: 0; height: 34px; padding: 0 10px; border-radius: 8px; background: #12141A; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 12px; box-sizing: border-box',
                                    )}
                                  />
                                  <button
                                    type="button"
                                    onClick={rq.send}
                                    style={css(
                                      'height: 34px; padding: 0 12px; border-radius: 8px; background: #5B9BFF; border: 0; color: #0B0D11; font: inherit; font-size: 12px; font-weight: 600; cursor: pointer',
                                    )}
                                  >
                                    Gửi
                                  </button>
                                </div>
                                <button
                                  type="button"
                                  onClick={rq.requestMap}
                                  style={css(
                                    'align-self: flex-start; height: 30px; padding: 0 10px; border-radius: 8px; background: transparent; border: 1px dashed #B3A6FF; color: #C9B8FF; font: inherit; font-size: 12px; cursor: pointer',
                                  )}
                                >
                                  Yêu cầu agent map evidence này
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </Fragment>
                    ))}
                  </div>
                </Fragment>
              ))}
              {v.detail.noGroups && (
                <>
                  <div
                    style={css(
                      'font-size: 13px; color: #8A93A2; padding: 12px; border-radius: 10px; border: 1px dashed #343A47',
                    )}
                  >
                    Topic này không có yêu cầu nào ở các level đang đánh giá.
                  </div>
                </>
              )}
            </div>
            <div style={css('display: flex; flex-direction: column; gap: 6px')}>
              <label htmlFor="topic-note" style={css('font-size: 12px; color: #A0A8B6')}>
                Note chung cho topic này · agent đọc khi đánh giá và map từng ý vào yêu cầu phù hợp
              </label>
              <textarea
                id="topic-note"
                value={v.detail.note}
                onChange={(event) => v.onNote(event.target.value)}
                rows={3}
                placeholder="VD: Tháng 11 mình đã kết nối team mobile và backend để thống nhất API…"
                style={css(
                  'width: 100%; min-height: 84px; padding: 12px; border-radius: 12px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 13px; line-height: 1.5; resize: vertical; box-sizing: border-box',
                )}
              ></textarea>
            </div>
          </aside>
        </>
      )}
      {v.isLight && (
        <>
          <aside
            aria-labelledby="oneonone-title"
            style={css(
              'flex: 3 1 540px; min-width: 0; background: linear-gradient(180deg, #171A22 0%, #14161D 100%); border: 1px solid #262A33; border-radius: 14px; padding: 18px; display: flex; flex-direction: column; gap: 14px; box-shadow: 0 16px 40px -30px rgba(0,0,0,0.9)',
            )}
          >
            <div
              style={css(
                'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px',
              )}
            >
              <div>
                <h2 id="oneonone-title" style={css('margin: 0; font-size: 16px; font-weight: 600')}>
                  1on1 · {v.lightName}
                </h2>
                <div style={css('font-size: 12px; color: #8A93A2; margin-top: 3px')}>
                  Review action kỳ trước · next action · lưu ý
                </div>
              </div>
              <button
                type="button"
                onClick={v.extract}
                style={css(
                  'height: 38px; padding: 0 14px; border-radius: 10px; border: 0; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; background: #B3A6FF; color: #0B0D11',
                )}
              >
                {v.extractLabel}
              </button>
            </div>
            {v.hasExtract && (
              <>
                <div
                  style={css(
                    'background: linear-gradient(180deg, rgba(155,140,255,0.10) 0%, rgba(155,140,255,0.03) 100%), #15171E; border: 1px solid rgba(179,166,255,0.55); border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; gap: 10px',
                  )}
                >
                  <div style={css('font-size: 12px; font-weight: 700; color: #C9B8FF')}>
                    ĐỀ XUẤT TỪ{' '}
                    <span style={css("font-family: 'JetBrains Mono', monospace")}>{v.ex.file}</span> · chọn
                    dòng muốn lưu
                  </div>
                  {v.ex.items.map((xi, i18) => (
                    <Fragment key={i18}>
                      <div style={css('display: flex; align-items: center; gap: 8px')}>
                        <button
                          type="button"
                          onClick={xi.toggle}
                          aria-pressed={xi.pressed}
                          aria-label={xi.aria}
                          style={css(xi.boxStyle)}
                        >
                          {xi.mark}
                        </button>
                        <span style={css(xi.kindStyle)}>{xi.kind}</span>
                        <span style={css('font-size: 13px; color: #E7E9EE')}>{xi.text}</span>
                      </div>
                    </Fragment>
                  ))}
                  <div style={css('display: flex; gap: 8px')}>
                    <button
                      type="button"
                      onClick={v.ex.apply}
                      style={css(
                        'height: 34px; padding: 0 12px; border-radius: 8px; background: #B3A6FF; border: 0; color: #0B0D11; font: inherit; font-size: 12px; font-weight: 700; cursor: pointer',
                      )}
                    >
                      Lưu vào 1on1
                    </button>
                    <button
                      type="button"
                      onClick={v.ex.dismiss}
                      style={css(
                        'height: 34px; padding: 0 12px; border-radius: 8px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 12px; cursor: pointer',
                      )}
                    >
                      Bỏ
                    </button>
                  </div>
                </div>
              </>
            )}
            <div style={css('display: flex; flex-wrap: wrap; align-items: flex-end; gap: 8px')}>
              <SortSelect value={v.osort.value} options={v.osort.options} onChange={v.osort.onChange} />
              <DateRangeFilter
                from={v.orc.from}
                to={v.orc.to}
                quick={v.orc.quick}
                onChange={v.orc.onChange}
              />
              {v.orc.active && (
                <>
                  <span style={css('font-size: 11px; color: #9CC2FF; padding-bottom: 8px')}>
                    {v.orc.info}
                  </span>
                </>
              )}
            </div>
            {v.orc.empty && (
              <>
                <div
                  style={css(
                    'font-size: 12px; color: #8A93A2; padding: 10px; border-radius: 9px; border: 1px dashed #343A47',
                  )}
                >
                  Không có mục nào trong khoảng ngày này.
                </div>
              </>
            )}
            <ol
              style={css(
                'position: relative; list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 14px',
              )}
            >
              <li
                aria-hidden="true"
                style={css(
                  'position: absolute; left: 5px; top: 8px; bottom: 8px; width: 2px; border-radius: 2px; background: #2A2F3A',
                )}
              ></li>
              {v.oneOnOnes.map((oo, i20) => (
                <Fragment key={i20}>
                  <li style={css('position: relative; display: flex; gap: 14px')}>
                    <span style={css(oo.dotStyle)}></span>
                    <div
                      style={css(
                        'flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 10px; padding: 12px; border-radius: 12px; background: #1B1F28; border: 1px solid #2A2F3A',
                      )}
                    >
                      <div style={css('display: flex; flex-wrap: wrap; align-items: center; gap: 8px')}>
                        <span
                          style={css(
                            "font-size: 14px; font-weight: 700; font-family: 'JetBrains Mono', monospace",
                          )}
                        >
                          {oo.date}
                        </span>
                        <span
                          style={css(
                            "font-size: 11px; font-family: 'JetBrains Mono', monospace; color: #9CC2FF",
                          )}
                        >
                          {oo.file}
                        </span>
                      </div>
                      <div>
                        <div
                          style={css(
                            'font-size: 10px; font-weight: 700; letter-spacing: 0.06em; color: #8A93A2; margin-bottom: 6px',
                          )}
                        >
                          REVIEW ACTION KỲ TRƯỚC
                        </div>
                        {oo.review.map((rv, i21) => (
                          <Fragment key={i21}>
                            <div
                              style={css(
                                'display: flex; align-items: center; gap: 8px; font-size: 13px; line-height: 1.7',
                              )}
                            >
                              <span style={css(rv.pillStyle)}>{rv.label}</span>
                              {rv.text}
                            </div>
                          </Fragment>
                        ))}
                      </div>
                      <div>
                        <div
                          style={css(
                            'font-size: 10px; font-weight: 700; letter-spacing: 0.06em; color: #8A93A2; margin-bottom: 6px',
                          )}
                        >
                          NEXT ACTION
                        </div>
                        {oo.next.map((nx, i22) => (
                          <Fragment key={i22}>
                            <div style={css('font-size: 13px; line-height: 1.7; color: #E7E9EE')}>→ {nx}</div>
                          </Fragment>
                        ))}
                      </div>
                      <div>
                        <div
                          style={css(
                            'font-size: 10px; font-weight: 700; letter-spacing: 0.06em; color: #8A93A2; margin-bottom: 6px',
                          )}
                        >
                          LƯU Ý
                        </div>
                        {oo.notes.map((nt, i23) => (
                          <Fragment key={i23}>
                            <div style={css('font-size: 13px; line-height: 1.7; color: #F2D08A')}>• {nt}</div>
                          </Fragment>
                        ))}
                      </div>
                    </div>
                  </li>
                </Fragment>
              ))}
            </ol>
            {v.opg.show && (
              <>
                <div
                  style={css(
                    'display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-top: 10px; border-top: 1px solid #232731',
                  )}
                >
                  <span style={css('font-size: 11px; color: #8A93A2')}>Buổi 1on1 {v.opg.info}</span>
                  <div style={css('display: flex; gap: 4px')}>
                    <button
                      type="button"
                      onClick={v.opg.prev}
                      aria-label="Trang trước"
                      style={css(v.opg.prevStyle)}
                    >
                      ‹
                    </button>
                    {v.opg.pages.map((pp, i24) => (
                      <Fragment key={i24}>
                        <button
                          type="button"
                          onClick={pp.pick}
                          aria-current={pp.current}
                          aria-label={`Trang ${pp.label}`}
                          style={css(pp.style)}
                        >
                          {pp.label}
                        </button>
                      </Fragment>
                    ))}
                    <button
                      type="button"
                      onClick={v.opg.next}
                      aria-label="Trang sau"
                      style={css(v.opg.nextStyle)}
                    >
                      ›
                    </button>
                  </div>
                </div>
              </>
            )}
            {v.noOneOnOne && (
              <>
                <div
                  style={css(
                    'font-size: 13px; color: #8A93A2; padding: 12px; border-radius: 10px; border: 1px dashed #343A47',
                  )}
                >
                  Chưa có buổi 1on1 nào. Bỏ log 1on1 vào folder logs rồi bấm “Trích từ log 1on1”.
                </div>
              </>
            )}
          </aside>
        </>
      )}
      <div style={css('flex: 2 1 340px; min-width: 0; display: flex; flex-direction: column; gap: 20px')}>
        <div
          style={css(
            'background: #12141A; border: 1px solid #262A33; border-radius: 14px; padding: 14px; display: flex; flex-direction: column; align-items: center; gap: 8px; background-image: radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1.3px); background-size: 22px 22px',
          )}
        >
          <div
            style={css(
              'align-self: stretch; display: flex; justify-content: space-between; align-items: center; font-size: 12px; color: #A0A8B6; flex-wrap: wrap; gap: 6px',
            )}
          >
            <span
              id="sec-radar"
              style={css(
                'font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #8A93A2',
              )}
            >
              Hiện tại vs mục tiêu
            </span>
            <span style={css('display: flex; gap: 10px')}>
              <span style={css('display: flex; align-items: center; gap: 5px')}>
                <span style={css('width: 12px; height: 3px; border-radius: 2px; background: #5B9BFF')}></span>
                Hiện tại
              </span>
              <span style={css('display: flex; align-items: center; gap: 5px')}>
                <span style={css('width: 12px; height: 0; border-top: 2px dashed #5FD49C')}></span>Mục tiêu
              </span>
            </span>
          </div>
          <svg
            role="img"
            aria-label={v.radar.aria}
            width="280"
            height="260"
            viewBox="0 0 280 260"
            style={css('overflow: visible')}
          >
            {v.radar.rings.map((rg, i25) => (
              <Fragment key={i25}>
                <path d={rg.d} style={css('fill: none; stroke: #2A2F3A; stroke-width: 1')}></path>
              </Fragment>
            ))}
            {v.radar.axes.map((ax, i26) => (
              <Fragment key={i26}>
                <path d={ax.d} style={css('stroke: #2A2F3A; stroke-width: 1')}></path>
              </Fragment>
            ))}
            <path
              d={v.radar.target}
              style={css(
                'fill: rgba(76,195,138,0.06); stroke: #5FD49C; stroke-width: 2; stroke-dasharray: 5 5',
              )}
            ></path>
            <path
              d={v.radar.current}
              style={css('fill: rgba(91,155,255,0.20); stroke: #5B9BFF; stroke-width: 2')}
            ></path>
            {v.radar.labels.map((lb, i27) => (
              <Fragment key={i27}>
                <text x={lb.x} y={lb.y} textAnchor="middle" style={css(lb.style)}>
                  {lb.text}
                </text>
              </Fragment>
            ))}
          </svg>
          <div style={css('font-size: 11px; color: #8A93A2')}>Số trên radar = số thứ tự topic trong bảng</div>
        </div>
        <div
          style={css(
            'background: #12141A; border: 1px solid #262A33; border-radius: 14px; padding: 12px 14px',
          )}
        >
          <div style={css('display: flex; align-items: center; justify-content: space-between; gap: 10px')}>
            <span
              id="sec-principle"
              style={css(
                'font-size: 12px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #8A93A2',
              )}
            >
              Nguyên tắc chung · {v.tabName}
            </span>
            <button
              type="button"
              onClick={v.togglePrinciple}
              style={css(
                'height: 30px; padding: 0 10px; border-radius: 8px; background: transparent; border: 1px solid #2A2F3A; color: #A0A8B6; font: inherit; font-size: 12px; cursor: pointer',
              )}
            >
              {v.principleBtn}
            </button>
          </div>
          {v.showPrinciple && (
            <>
              <div
                style={css(
                  'font-size: 13px; color: #C9CED8; line-height: 1.6; margin-top: 8px; white-space: pre-line',
                )}
              >
                {v.principle}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
