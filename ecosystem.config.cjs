module.exports = {
  apps: [
    {
      name: 'webapp',
      script: '/home/user/webapp/node_modules/wrangler/bin/wrangler.js',
      args: 'pages dev /home/user/webapp/dist --ip 0.0.0.0 --port 3000',
      cwd: '/home/user/webapp',
      env: {
        NODE_ENV: 'development',
        PORT: 3000
      },
      watch: false,
      instances: 1,
      exec_mode: 'fork'
    }
  ]
}
