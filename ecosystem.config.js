module.exports = {
  apps: [
    {
      name: "server-form-builder-data-driven",
      script: "dist/server.js",
      instances: "max",
      exec_mode: "cluster",
      env: {
        NODE_ENV: "production",
        PORT: 5000,
      },
      watch: false,
    },
  ],
};
