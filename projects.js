// 每个项目放在仓库的一个顶层文件夹里，入口是该文件夹的 index.html。
// 新增项目时仿照下方追加一项。folder 写原始目录名，保留空格。
// 只需填写 title、folder、zh、en。封面 cover 可省略，或填图片的相对路径。
// 按数组顺序编号。标题和试玩链接指向游戏或作品，说明链接指向对应的 GitHub 目录。
const projects = [
  {
    title: "Tank Arena",
    folder: "Tank Arena",
    zh: "让你的 AI 驾驶坦克，在迷宫里挑战 GPT v7。",
    en: "Pit your AI against GPT v7 in a maze of ricocheting shells.",
    category: ["AI 游戏", "AI game"],
    action: ["开一局", "Play"],
    cover: "tank"
  }
];
