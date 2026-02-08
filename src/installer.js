const path = require('path');
const fs = require('fs-extra');
const execa = require('execa');
const chalk = require('chalk');

function detectPackageManager() {
  try {
    execa.commandSync('pnpm --version');
    return 'pnpm';
  } catch (e) {}
  try {
    execa.commandSync('yarn --version');
    return 'yarn';
  } catch (e) {}
  return 'npm';
}

async function installPackages(projectDir, pkgManager, framework, feature) {
  console.log(chalk.yellow(`开始安装 ${feature}（框架：${framework}）...`));
  const pkgs = getPackagesFor(feature, framework);
  if (!pkgs || pkgs.length === 0) {
    console.log(chalk.gray('没有需要安装的包'));
    return;
  }
  const cmd = buildInstallCommand(pkgManager, pkgs);
  try {
    await execa.command(cmd, { cwd: projectDir, stdio: 'inherit' });
    // Post-install actions
    await postInstall(projectDir, feature, framework);
    console.log(chalk.green(`${feature} 安装成功。`));
  } catch (err) {
    console.error(chalk.red(`${feature} 安装失败：`), err.message);
    console.error(chalk.gray('尝试手动运行：', cmd));
  }
}

function getPackagesFor(feature, framework) {
  const map = {
    router: {
      Vue: ['vue-router@4'],
      React: ['react-router-dom'],
      Angular: []
    },
    typescript: {
      Vue: ['typescript', 'ts-node'],
      React: ['typescript', '@types/react', '@types/react-dom'],
      Angular: ['typescript']
    },
    eslint: {
      Vue: ['eslint', 'eslint-plugin-vue'],
      React: ['eslint', 'eslint-plugin-react'],
      Angular: ['eslint']
    }
  };
  return map[feature] ? map[feature][framework] || [] : [];
}

function buildInstallCommand(pkgManager, pkgs) {
  if (pkgManager === 'pnpm') return `pnpm add -D ${pkgs.join(' ')}`;
  if (pkgManager === 'yarn') return `yarn add -D ${pkgs.join(' ')}`;
  return `npm install -D ${pkgs.join(' ')}`;
}

async function postInstall(projectDir, feature, framework) {
  if (feature === 'router') {
    if (framework === 'Vue') {
      const routerFile = path.join(projectDir, 'src', 'router', 'index.js');
      await fs.ensureDir(path.dirname(routerFile));
      const content = `import { createRouter, createWebHistory } from 'vue-router';\nimport Home from '../views/Home.vue';\nconst routes = [{ path: '/', component: Home }];\nconst router = createRouter({ history: createWebHistory(), routes });\nexport default router;\n`;
      await fs.writeFile(routerFile, content, 'utf8');
      // Update main.js if exists
      const mainJs = path.join(projectDir, 'src', 'main.js');
      if (await fs.pathExists(mainJs)) {
        let main = await fs.readFile(mainJs, 'utf8');
        if (!/createRouter/.test(main)) {
          main = main.replace(/(createApp\([^\)]+\)\.mount\([^\)]+\))/s, `import router from './router';\n$1`);
          await fs.writeFile(mainJs, main, 'utf8');
        }
      }
    }
    if (framework === 'React') {
      const routerFile = path.join(projectDir, 'src', 'AppRouter.jsx');
      const content = `import { BrowserRouter, Routes, Route } from 'react-router-dom';\nimport Home from './views/Home';\nexport default function AppRouter(){\n  return (<BrowserRouter><Routes><Route path='/' element={<Home/>} /></Routes></BrowserRouter>);\n}\n`;
      await fs.ensureDir(path.dirname(routerFile));
      await fs.writeFile(routerFile, content, 'utf8');
    }
  }

  if (feature === 'typescript') {
    const tsconfig = {
      compilerOptions: {
        target: 'ES2019',
        module: 'ESNext',
        strict: true,
        esModuleInterop: true,
        skipLibCheck: true,
        forceConsistentCasingInFileNames: true
      },
      include: ['src']
    };
    await fs.writeFile(path.join(projectDir, 'tsconfig.json'), JSON.stringify(tsconfig, null, 2), 'utf8');
    // Rename .js to .ts/.jsx where reasonable (simple approach)
    const srcDir = path.join(projectDir, 'src');
    if (await fs.pathExists(srcDir)) {
      const files = await fs.readdir(srcDir);
      for (const f of files) {
        const full = path.join(srcDir, f);
        const stat = await fs.stat(full);
        if (stat.isFile() && f.endsWith('.js')) {
          await fs.move(full, full.replace(/\.js$/, '.ts'));
        }
        if (stat.isFile() && f.endsWith('.jsx')) {
          await fs.move(full, full.replace(/\.jsx$/, '.tsx'));
        }
      }
    }
  }

  if (feature === 'eslint') {
    const eslintrc = {
      env: { browser: true, es2021: true },
      extends: [],
      parserOptions: { ecmaVersion: 12, sourceType: 'module' },
      rules: {}
    };
    if (framework === 'Vue') eslintrc.extends.push('plugin:vue/vue3-recommended');
    if (framework === 'React') eslintrc.extends.push('plugin:react/recommended');
    await fs.writeFile(path.join(projectDir, '.eslintrc.json'), JSON.stringify(eslintrc, null, 2), 'utf8');
  }
}

module.exports = { detectPackageManager, installPackages };
