/**
 * 空占位模块：PaddleOCR.js 主入口静态导入了 @techstark/opencv-js 与 clipper-lib，
 * 仅在 worker:false 直连模式里用到；本应用按 ADR 006 固定走 worker:true，
 * 嵌套 Worker（worker-entry-*.js）已自带这两个依赖。
 */
export default {};
