import { describe, expect, it } from 'vitest';
import { detectToc } from './toc-detector.ts';
import type { PageText } from './types.ts';

function span(str: string, fontSize: number, y: number, fontName = 'Regular') {
  return { str, fontSize, fontName, x: 72, y, width: str.length * fontSize * 0.5 };
}

function page(pageIndex: number, spans: ReturnType<typeof span>[]): PageText {
  return { pageIndex, width: 600, height: 800, spans };
}

describe('字号聚类（对抗 PDF 浮点噪声）', () => {
  it('将 13.98/14.0/14.02 聚类为同一层级', () => {
    // 模拟真实 PDF 噪声：三个字号本应是同一级，但有浮点误差
    const toc = detectToc([
      page(0, [
        span('一级标题 A', 14.02, 750, 'Bold'),
        span('正文文本', 10, 700),
        span('一级标题 B', 13.98, 650, 'Bold'),
        span('正文文本', 10, 600),
        span('一级标题 C', 14.0, 550, 'Bold'),
        span('正文文本', 10, 500),
      ]),
    ]);

    // 聚类后应该只有 1 个层级，不会拆成 3 层
    expect(toc).toHaveLength(3); // 三个标题同级
    expect(toc.map(t => t.level)).toEqual([1, 1, 1]);
  });

  it('不同大小的字号仍然正确区分层级并形成嵌套树', () => {
    const toc = detectToc([
      page(0, [
        span('一级标题', 20, 750, 'Bold'),
        span('二级标题', 16, 700, 'Bold'),
        span('三级标题', 14, 650, 'Bold'),
        span('正文文本', 10, 600),
      ]),
    ]);

    // 聚类后，20pt是level 1, 16pt是level 2, 14pt是level 3
    // 树结构: 一级标题 -> 二级标题 -> 三级标题
    expect(toc).toHaveLength(1); // 根只有 1 个
    expect(toc[0].title).toBe('一级标题');
    expect(toc[0].level).toBe(1);

    expect(toc[0].children).toHaveLength(1);
    expect(toc[0].children[0].title).toBe('二级标题');
    expect(toc[0].children[0].level).toBe(2);

    expect(toc[0].children[0].children).toHaveLength(1);
    expect(toc[0].children[0].children[0].title).toBe('三级标题');
    expect(toc[0].children[0].children[0].level).toBe(3);
  });

  it('仅比正文大 10% 的标题被正确检测为同一级', () => {
    // body size = 10
    // min heading ratio = 1.1
    // So 11pt should be detected as heading
    const toc = detectToc([
      page(0, [
        span('小字号标题', 11.0, 750, 'Bold'),
        span('小字号标题', 11.05, 700, 'Bold'),
        span('小字号标题', 10.95, 650, 'Bold'),
        span('正文文本', 10, 600),
      ]),
    ]);

    // All 3 headings at same level
    expect(toc).toHaveLength(3);
    expect(toc.every(t => t.level === 1)).toBe(true);
  });
});
