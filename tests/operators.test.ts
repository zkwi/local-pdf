import { OPS } from 'pdfjs-dist';
import { describe, expect, it } from 'vitest';
import { walkOperatorList } from '../src/core/pdf/operators.ts';

const IDENTITY: readonly number[] = [1, 0, 0, 1, 0, 0];

/** DrawOPS 编码：moveTo(0), lineTo(1), closePath(4) */
function rectOps(x: number, y: number, w: number, h: number): number[] {
  return [0, x, y, 1, x + w, y, 1, x + w, y + h, 1, x, y + h, 4];
}

function lineOps(x0: number, y0: number, x1: number, y1: number): number[] {
  return [0, x0, y0, 1, x1, y1];
}

describe('walkOperatorList', () => {
  it('paintFormXObjectBegin/End 应用并恢复 Form XObject 变换矩阵与线宽', () => {
    const fnArray: number[] = [
      OPS.setLineWidth,
      OPS.paintFormXObjectBegin,
      OPS.setLineWidth,
      OPS.constructPath,
      OPS.save,
      OPS.transform,
      OPS.paintImageXObject,
      OPS.restore,
      OPS.paintFormXObjectEnd,
      // Form 结束后 CTM 与线宽均已恢复
      OPS.constructPath,
    ];
    const argsArray: unknown[] = [
      [1],
      // 平移 (100, 200)、缩放 2 倍
      [
        [2, 0, 0, 2, 100, 200],
        [0, 0, 100, 100],
      ],
      [1.5],
      [OPS.stroke, [lineOps(0, 10, 50, 10)]],
      [],
      [40, 0, 0, 30, 10, 20],
      ['img1'],
      [],
      [],
      [OPS.stroke, [lineOps(0, 5, 40, 5)]],
    ];

    const graphics = walkOperatorList({ fnArray, argsArray }, IDENTITY, 0);

    // 图像经 Form 矩阵 (2x + 100, 2y + 200) 和内部 [40,0,0,30,10,20] 复合后位于 (120, 240) 80×60
    expect(graphics.images).toHaveLength(1);
    expect(graphics.images[0].bbox).toEqual({ x: 120, y: 240, width: 80, height: 60 });

    // Form 内线段：y = 2*10+200 = 220, x = 100..200, thickness = 1.5*2 = 3
    // Form 外线段：y = 5, x = 0..40, thickness 恢复为 1
    expect(graphics.segments).toHaveLength(2);
    expect(graphics.segments[0]).toMatchObject({
      orientation: 'horizontal',
      start: 100,
      end: 200,
      position: 220,
      thickness: 3,
    });
    expect(graphics.segments[1]).toMatchObject({
      orientation: 'horizontal',
      start: 0,
      end: 40,
      position: 5,
      thickness: 1,
    });
  });

  it('save/restore 与 beginGroup/endGroup 保存并恢复 lineWidth 与 CTM', () => {
    const fnArray: number[] = [
      OPS.setLineWidth,
      OPS.beginGroup,
      OPS.setLineWidth,
      OPS.transform,
      OPS.endGroup,
      OPS.constructPath,
    ];
    const argsArray: unknown[] = [
      [1],
      [{ isolated: true }],
      [20],
      [1, 0, 0, 1, 500, 500],
      [{ isolated: true }],
      // 若 lineWidth=20 或平移 (500,500) 泄漏，这里会被过滤或位置错位
      [OPS.stroke, [lineOps(10, 20, 90, 20)]],
    ];

    const graphics = walkOperatorList({ fnArray, argsArray }, IDENTITY, 0);
    expect(graphics.segments).toHaveLength(1);
    expect(graphics.segments[0]).toMatchObject({
      start: 10,
      end: 90,
      position: 20,
      thickness: 1,
    });
  });

  it('过滤 OPS.endPath 裁剪路径并拒绝过粗的描边线段', () => {
    const fnArray: number[] = [
      // 细长裁剪框 re W n（OPS.endPath），不应产出填充框线
      OPS.constructPath,
      // 真正的细长填充框线（OPS.fill），应保留
      OPS.constructPath,
      // 过粗描边（lineWidth=12 > 6pt），不应作为表格框线
      OPS.setLineWidth,
      OPS.constructPath,
    ];
    const argsArray: unknown[] = [
      [OPS.endPath, [rectOps(10, 50, 200, 1)]],
      [OPS.fill, [rectOps(10, 80, 200, 1)]],
      [12],
      [OPS.stroke, [lineOps(10, 120, 210, 120)]],
    ];

    const graphics = walkOperatorList({ fnArray, argsArray }, IDENTITY, 0);
    expect(graphics.segments).toHaveLength(1);
    expect(graphics.segments[0]).toMatchObject({
      orientation: 'horizontal',
      start: 10,
      end: 210,
      position: 80.5,
    });
  });
});
