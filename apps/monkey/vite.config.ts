import { resolve } from 'node:path'
import * as transformer from '@libmedia/cheap/build/transformer'
import typescript from '@rollup/plugin-typescript'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { visualizer } from 'rollup-plugin-visualizer'
import { defineConfig } from 'vite'
import monkey, { cdn } from 'vite-plugin-monkey'
import svgLoader from 'vite-svg-loader'
import PKG from './package.json'

// eslint-disable-next-line node/prefer-global/process
const env = process.env

const icons = {
  prod: 'https://115.com/favicon.ico',
  dev: 'https://vitejs.dev/logo.svg',
}
const isProd = env.NODE_ENV === 'production'
const isAnalyze = env.ANALYZE === 'true'
const _cdn = cdn.jsdelivrFastly
const repository = env.GITHUB_REPOSITORY
const homepage = repository && /^[\w.-]+\/[\w.-]+$/.test(repository)
  ? `https://github.com/${repository}`
  : 'https://github.com/Serendipity404/115Kit'
/** 安装后统一通过 Greasy Fork 检查更新。 */
const greasyForkDownloads = 'https://update.greasyfork.org/scripts/612470/115Kit'

// https://vitejs.dev/config/
export default defineConfig({
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  build: {
    // Greasy Fork 的安装包需要保留可读的 JavaScript 源码。
    minify: false,
    cssMinify: true,
  },
  optimizeDeps: {
    exclude: ['@libmedia/avplayer'],
  },
  plugins: [
    typescript({
      // ref: https://zhaohappy.github.io/libmedia/docs/guide/quick-start#%E7%BC%96%E8%AF%91%E9%85%8D%E7%BD%AE
      // 配置使用的 tsconfig.json 配置文件
      // include 中需要包含要处理的文件
      tsconfig: './tsconfig.app.json',
      transformers: {
        before: [
          {
            type: 'program',
            factory: (program) => {
              return transformer.before(program)
            },
          },
        ],
      },
    }),
    vue(),
    tailwindcss(),
    svgLoader(),
    visualizer({
      filename: 'dist/stats.html',
      open: isAnalyze,
      gzipSize: true,
      brotliSize: true,
    }),
    monkey({
      entry: 'src/main.ts',
      // SystemJS 的初始化放到脚本正文，避免通过 data: URL 加载代码。
      format: {
        generate: ({ userscript }) => userscript.replace(/^\/\/ @require\s+data:application\/javascript,.*\n/gm, ''),
      },
      userscript: {
        'name': '115Kit',
        'icon': isProd ? icons.prod : icons.dev,
        'namespace': 'https://github.com/Serendipity404/115Kit',
        'author': 'Serendipity404',
        'homepage': homepage,
        'description': PKG.description,
        'supportURL': `${homepage}/issues`,
        'license': PKG.license,
        'run-at': 'document-start',
        'include': [
          'https://115.com/?ct*',
          'https://115.com/?aid*',
          // 新版 115 页面
          'https://115.com/storage/*',
          'https://115.com/players/*',
          'https://115.com/web/lixian/master/video/*',
          'https://115.com/web/lixian/master/magnet/*',
          'https://dl.115cdn.net/video/token',
        ],
        'exclude': [
          'https://*.115.com/bridge*',
          'https://*.115.com/static*',
          'https://q.115.com/*',
        ],
        // 自动允许脚本跨域访问的域名
        'connect': [
          '115.com',
          '115vod.com',
          'aps.115.com',
          'webapi.115.com',
          'proapi.115.com',
          'clouddownload.115.com',
          'uplb.115.com',
          'cpats01.115.com',
          'dl.115cdn.net',
          'cdnfhnfile.115cdn.net',
          'v.anxia.com',
          'subtitlecat.com',
          'javbus.com',
          'javdb.com',
          'jdbstatic.com',
          'missav.ws',
          'api-shoulei-ssl.xunlei.com',
          'subtitle.v.geilijiasu.com',
        ],
        'resource': {
          icon: 'https://115.com/favicon.ico',
        },
        'downloadURL': `${greasyForkDownloads}.user.js`,
        'updateURL': `${greasyForkDownloads}.meta.js`,
      },
      build: {
        fileName: '115kit.user.js',
        metaFileName: '115kit.meta.js',
        externalGlobals: {
          'vue': _cdn('Vue', 'dist/vue.global.prod.js'),
          'localforage': _cdn('localforage', 'dist/localforage.min.js'),
          'lodash': _cdn('_', 'lodash.min.js'),
          'big-integer': _cdn('bigInt', 'BigInteger.min.js'),
          'blueimp-md5': _cdn('md5', 'js/md5.min.js'),
          'dayjs': _cdn('dayjs', 'dayjs.min.js'),
          'jschardet': _cdn('jschardet', 'dist/jschardet.min.js'),
          '@cbingbing/demuxer': _cdn('Demuxer', 'dist/demuxer.all.umd.js'),
          'hls.js': _cdn('Hls', 'dist/hls.min.js'),
          'm3u8-parser': _cdn('m3u8Parser', 'dist/m3u8-parser.min.js'),
          'photoswipe': _cdn('PhotoSwipe', 'dist/umd/photoswipe.umd.min.js'),
          'photoswipe/lightbox': _cdn('PhotoSwipeLightbox', 'dist/umd/photoswipe-lightbox.umd.min.js'),
        },
      },
    }),
  ],
})
