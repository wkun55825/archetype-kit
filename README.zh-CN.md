# archetype-kit

**人格/原型测试计分引擎：确定性计分，发布前先查平衡与可达性。**

[English README](./README.md)

很多测试工具会让你把一个「一半结果根本测不出来」或者「80% 的人都测出同一个结果」的测试直接发出去，然后你在评论区才发现。archetype-kit 是一个零依赖的 JavaScript 库：计分完全确定性，还能在发布前帮你校验结构、模拟答题分布。

- **确定性计分** —— 同样的答案永远得到同样的结果。没有随机分配，没有暗中调分布。
- **平衡/可达性检查** —— `validateQuiz()` 指出结构问题和可疑设计；`simulateQuiz()` 用固定种子的随机答题者跑模拟，看每个结果占多少、哪些结果根本测不出来。
- **零依赖、离线运行** —— 一个 ESM 文件，Node ≥ 18 和现代浏览器都能跑。答案不离开页面。
- **结果可分享** —— `encodeResult()` / `decodeResult()` 把结果编码进 URL hash，UTF-8 安全，中文没问题。

## 安装

```sh
npm install github:wkun55825/archetype-kit
```

也可以在浏览器里直接用 CDN：

```html
<script type="module">
  import { defineQuiz, scoreQuiz } from "https://cdn.jsdelivr.net/gh/wkun55825/archetype-kit@main/src/index.js";
</script>
```

## 快速开始

```js
import { defineQuiz, scoreQuiz, validateQuiz, simulateQuiz } from "archetype-kit";

const quiz = defineQuiz({
  title: "跨年夜，你是哪种守夜人？",
  dimensions: [
    { id: "spark", label: "热闹值" },
    { id: "calm", label: "松弛感" },
  ],
  questions: [
    {
      id: "q1",
      text: "晚上 7 点，你的第一件事是？",
      options: [
        { id: "a", label: "拉群喊人去看烟花", scores: { spark: 3 } },
        { id: "b", label: "换上最舒服的睡衣", scores: { calm: 3 } },
      ],
    },
    // …更多题目
  ],
  results: [
    { id: "host", title: "烟火派对家", target: { spark: 75, calm: 25 } },
    { id: "hermit", title: "被窝哲学家", target: { spark: 25, calm: 75 } },
  ],
});

const outcome = scoreQuiz(quiz, { q1: "a" /* … */ });
console.log(outcome.result.title);   // 最接近的结果
console.log(outcome.ranking);        // 全部结果排名，带匹配度
console.log(outcome.dimensions);     // 归一化到 0–100 的维度分
```

### 计分原理

1. 每个选项给若干维度加分（`scores`）。没写的维度按 0 分，可以给负分。
2. 维度总分按「该维度在所有题目中能拿到的最低分—最高分」归一化到 0–100。
3. 每个结果在 0–100 空间里声明一个**目标向量**（`target`）。按加权 RMS 距离排序，维度权重 `weight` 默认 1。
4. 平局规则固定：距离小者优先 → `priority` 小者优先（默认 0）→ 结果 id 字典序。

## 发布前查平衡

这是别的测试库最容易跳过的一步。发布前跑两个检查：

```js
const report = validateQuiz(quizConfig);
// report.errors   —— id 重复、未知维度、target 超出 0–100 等硬错误
// report.warnings —— 维度没人计分、两个结果目标太接近、
//                    极端 target 几乎没人能到、选项数量不齐

const sim = simulateQuiz(quiz, { samples: 10000, seed: 1 });
// sim.distribution —— [{ id, count, percent }, …] 按人数排序
// sim.unreachable  —— 模拟中零人测到的结果 id
```

如果某个结果测不出来，或者占了 70% 的模拟答题者，就调整选项分或目标向量再跑。模拟带固定种子，数字可复现，适合放进代码评审和 CI。

仓库里带了一个完整例子（[`examples/`](./examples)）：6 道题的跨年夜守夜人测试，和可直接运行的平衡检查脚本：

```sh
node examples/balance-check.mjs
# Validation: OK
# Simulation: 10000 uniform-random respondents (seed 1)
#   被窝哲学家 (blanket-philosopher): 3074 (30.74%) …
#   All results are reachable.
```

## API

| 函数 | 说明 |
| --- | --- |
| `defineQuiz(config)` | 校验并归一化配置，返回深度冻结的 quiz。出错时抛错并列出全部问题。 |
| `validateQuiz(configOrQuiz)` | 返回 `{ ok, errors, warnings }`，内容问题不抛错。 |
| `scoreQuiz(quiz, answers)` | `answers` 是 questionId → optionId 的映射（必须答全）。返回 `{ result, ranking, dimensions, answers }`。 |
| `simulateQuiz(quiz, { samples, seed })` | 固定种子的均匀随机模拟。返回 `{ samples, seed, distribution, unreachable }`。 |
| `encodeResult(payload)` | JSON 数据 → URL hash 安全的 base64url 字符串（UTF-8/中文安全，Node 与浏览器通用）。 |
| `decodeResult(str)` | `encodeResult` 的逆操作。 |

自带 TypeScript 类型（`src/index.d.ts`）。

## 演示

[`demo/index.html`](./demo/index.html) 是一个完整的演示页（例子里的跨年夜测试，一题一屏，结果卡带维度条，可复制分享链接）。ES module 导入需要 HTTP，先在仓库根目录起个静态服务：

```sh
python3 -m http.server 8000
# 然后打开 http://localhost:8000/demo/
```

## 设计原则

- **确定性、可解释。** 用户问「我为什么是这个结果」，应该能用算术回答，而不是玄学。
- **平衡是正确性的一部分。** 测不出来的结果就是 bug，应该在发布前被抓到，而不是被用户抓到。
- **小巧、离线。** 零依赖、不追踪、不联网。落地页、小程序 webview、静态站都能嵌。
- **娱乐定位。** archetype-kit 适用于人格/原型测试、社区互动和产品体验。它不是临床、招聘、医疗、法律或财务评估工具，结果也不应被这样呈现。

## 参与贡献

欢迎提 issue 和 PR，见 [CONTRIBUTING.md](./CONTRIBUTING.md)。跑测试：

```sh
npm test
npm run check   # 对例子测试做平衡检查
```

## 许可证

[MIT](./LICENSE)
