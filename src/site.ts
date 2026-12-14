import { homepage, version } from '../package.json';

/** 浏览器和构建脚本都从 package.json 获取站点地址与版本号。 */
export const SITE = {
  repo: 'https://github.com/zkwi/local-pdf',
  /** 页脚的反馈入口：直接落到 Issue 模板选择页 */
  issues: 'https://github.com/zkwi/local-pdf/issues/new/choose',
  changelog: 'https://github.com/zkwi/local-pdf/blob/main/CHANGELOG.md',
  version,
  origin: homepage,
  /** 页面上"试试示例"用的文件，放在 public/samples/ */
  samplePath: 'samples/demo.pdf',
} as const;
