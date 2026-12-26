# 鹈鹕快线 · Pelican Express

同一个「鹈鹕骑自行车」2D 动画测试题，交给不同的模型来做，看看各自会交出怎样的作品。这里是各模型作品的合集，每个模型一个目录，保留原始产物，不做二次修改。

| 模型（推理档位） | 作品 | 实现 | 入口 |
| --- | --- | --- | --- |
| 6.3 Astra Extra High | 鹈鹕快线 · 自行车骑鹈鹕 | 单文件 HTML + SVG | [index.html](index.html) |
| 6.3 Astra Medium | 鹈鹕骑自行车 · 鹈鹕的海岸骑行 | 单文件 HTML + Canvas 2D | [gpt 6.3astra Medium/index.html](gpt%206.3astra%20Medium/index.html) |
| GLM5.4 MAX | 鹈鹕骑行 · Pelican Rider | Vue 3 + Vite 工程（Canvas 2D + WebAudio） | [GLM5.4_MAX/pelican-rider](GLM5.4_MAX/pelican-rider) |

前两个作品都是单文件 HTML，下载后用浏览器打开即可离线播放，无需安装依赖；GLM5.4 MAX 是一个 Vite 工程，需要构建或本地服务运行，见下方说明。

## 6.3 Astra Extra High · 鹈鹕快线

一辆红色自行车骑在白鹈鹕背上，掠过灯塔和帆船。点击鹈鹕，它会带着自行车跃升，再展开翅膀滑翔。

![自行车骑着系红围巾的鹈鹕飞过海岸](preview.png)

插画和动画使用原生 SVG 和 JavaScript 编写，全部在一个 [index.html](index.html) 里。

| 操作 | 快捷键 |
| --- | --- |
| 播放或暂停 | 空格 |
| 从头播放 | R |
| 跃升 | ↑ |
| 切换全屏 | F |

底部可切换 0.5×、1× 和 1.5× 倍速。系统开启“减少动态效果”时，页面会等待你点击播放。

## 6.3 Astra Medium · 鹈鹕的海岸骑行

戴蓝帽、系红围巾的白鹈鹕沿海岸骑行，脚蹼跟着踏板转动，灯塔和帆船从身后掠过。

动画使用 Canvas 2D 和 JavaScript 绘制，同样是单文件 [gpt 6.3astra Medium/index.html](gpt%206.3astra%20Medium/index.html)。点击底部按钮可暂停或继续播放，也可以切换 0.5×、1× 和 2× 倍速。

## GLM5.4 MAX · Pelican Rider

一只鹈鹕骑着自行车沿海岸公路前行的纯程序化 2D 动画：没有任何图片素材，也没有设置面板，画面里的每一根线条、每一个动作、每一声声音都是代码实时生成的。技术栈为 **Vue 3 + Vite + Canvas 2D + WebAudio**，源码位于 [GLM5.4_MAX/pelican-rider](GLM5.4_MAX/pelican-rider)。

亮点：

- **鹈鹕自己会演**：带冷却时间的行为大脑按权重随机切换，包括巡航、冲刺、滑行、从车篮叼鱼吞下、接住海鸥丢下来的鱼、理羽、打哈欠、伸懒腰、唱歌、按铃吓跑螃蟹、过减速带、冲水坑、夜里打瞌睡等。
- **可以戳它**：鼠标移动眼睛会跟着看；点身体 / 翅膀会吓一跳 `SQUAWK!`，点喙、喉囊、车铃、车篮、尾巴都有不同反应。
- **会变化的世界**：一天 24 小时压缩成 5 分钟循环（日出、正午、黄昏、星空），路灯和车灯天黑亮起，海边有帆船、货轮、跃起的海豚，路边有椰子树、长椅、「鹈鹕出没」路牌、小镇、鱼市、码头和灯塔。
- **纯物理动画**：姿态通道由弹簧驱动，脖子是 Catmull-Rom 样条，腿和翅膀用两骨 IK 解开，脚始终踩在踏板上，翼尖始终扣在车把上。

### 运行

```bash
cd GLM5.4_MAX/pelican-rider
npm install
npm run dev        # 开发模式，默认 http://127.0.0.1:5173
npm run build      # 构建产物输出到 dist/
npm run preview    # 预览构建产物
```

仓库里已包含构建好的 `dist/`，但由于使用了 ES Module 脚本，需要通过 HTTP 访问（`npm run preview` 或任意静态服务器），不能直接双击以 `file://` 打开。

## 许可

[MIT](LICENSE) © 2026 Clouds-Na
