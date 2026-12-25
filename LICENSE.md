# TodayHealth AI 使用与来源

本工程原创部分由权利人保留版权。公开展示源码不额外授予商业再分发许可。引用、复用或再发布时应先核实相应权利。第三方开源库及公有领域数据继续按原许可使用。

- 本地 TodayHealth_v1 与 TodayHealth_v2/baseline 的 mini/lib 提供目标计算、食品份量折算、标签解析与双语食品库。网页版改为 ESM，剥离微信、条形码与历史存储接口，并复用 health1 图标。
- [USDA SR Legacy](https://fdc.nal.usda.gov/) 32 项，CC0 1.0。 [FDA 生鲜营养表](https://www.fda.gov/food/nutrition-food-labeling-and-critical-foods/nutrition-information-raw-fruits-vegetables-and-fish) 61 项，仅采用公开数值及简译，未复制海报或徽标。原版手工整理，有舍入与食品差异，未逐条重新测定。
- Vue 使用 MIT，Lucide 使用 ISC 与 Feather MIT，idb 使用 ISC。Vite、Playwright、Wrangler、Miniflare、sharp 仅用于开发、构建、测试或部署。
- Tesseract.js 与 tesseract.js-core 使用 Apache-2.0。[语言数据包](https://github.com/naptha/tessdata) 的 npm 包标注 MIT，Tesseract 训练数据沿用 [Apache-2.0](https://github.com/tesseract-ocr/tessdata)。生产构建包含本机识别所需文件，主要运行依赖许可见构建生成的 NOTICE.txt。

MIT License for language data packages

Copyright (c) Balearica and contributors

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

