export default defineAppConfig({
  pages: [
    'pages/home/index',
    'pages/create/index',
    'pages/result/index',
    'pages/mine/index',
    'pages/play/index',
    'pages/testDetail/index'
  ],
  window: {
    backgroundTextStyle: 'dark',
    navigationBarBackgroundColor: '#0F0F17',
    navigationBarTitleText: '恐怖耐受度试片',
    navigationBarTextStyle: 'white',
    backgroundColor: '#0F0F17'
  },
  tabBar: {
    color: '#64748B',
    selectedColor: '#7C3AED',
    backgroundColor: '#1A1A2E',
    borderStyle: 'black',
    list: [
      {
        pagePath: 'pages/home/index',
        text: '测试大厅'
      },
      {
        pagePath: 'pages/create/index',
        text: '创建测试'
      },
      {
        pagePath: 'pages/result/index',
        text: '结果分析'
      },
      {
        pagePath: 'pages/mine/index',
        text: '我的'
      }
    ]
  }
})
