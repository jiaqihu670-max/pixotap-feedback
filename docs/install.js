// Shared by GitHub Pages and every self-hosted dashboard. Never copy the dashboard's own origin.
export const repository = 'https://github.com/jiaqihu670-max/pixotap-feedback'
export const version = '0.3.0'
export const download =
  repository + '/releases/download/v' + version + '/PixoTap-Feedback-' + version + '.zip'
export const prompt =
  '请从 ' +
  repository +
  ' 下载 v' +
  version +
  ' 到项目外，先读 docs/CONNECT.md，为当前项目接入 PixoTap，普通用户只显示反馈图标，可框选留言。仅向验证通过的作者显示工作台和可隐藏的自动总结，只有我点批准后才让我的编程助手在独立分支修复并测试，不推送、不发布，完成自测后给我工作台地址。'
