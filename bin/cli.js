#!/usr/bin/env node

const path = require('path');
const fs = require('fs-extra');
const inquirer = require('inquirer');
const { default: chalk } = require('chalk');
const { default: ora } = require('ora');
const { Command } = require('commander');
const pkg = require('../package.json');
const { cloneRepo } = require('../src/git');
const { detectPackageManager, installPackages } = require('../src/installer');

const program = new Command();

program.name(pkg.name).description(pkg.description);
program.version(pkg.version, '--version', '查看版本号');
program.helpOption('--help', '显示使用说明');
program.on('--help', () => {
  console.log('');
  console.log('使用示例:');
  console.log('  frontend-cli init -p <project-name> -r <repo> 初始化项目并交互式选择克隆远程仓库与安装前端特性');
  console.log('  frontend-cli clone -r <repo> 仅克隆仓库并显示常见故障排查（默认存到当前目录）');
  console.log('');
});


async function runInteractiveFlow(repoUrlInput, targetDirInput, projectNameInput) {
  console.log(chalk.green.bold('Frontend Scaffold CLI'));

  const repoUrl = repoUrlInput || (await inquirer.prompt([{ name: 'repoUrl', message: '请输入远程仓库的 URL：' }])).repoUrl;
  const projectName = projectNameInput || program.args[1] || (await inquirer.prompt([{ name: 'projectName', message: '请输入项目名称（留空则使用默认名称）：' }])).projectName;
  const targetDir = targetDirInput || projectName || (await inquirer.prompt([{ name: 'targetDir', message: '请输入本地克隆目录（留空则使用默认目录）：' }])).targetDir;

  const spinner = ora('正在克隆仓库...').start();
  try {
    const dest = await cloneRepo(repoUrl, targetDir || undefined, (progress) => {
      spinner.text = `克隆进度：${progress}`;
    });
    spinner.succeed('仓库克隆完成：' + dest);

    const { framework } = await inquirer.prompt([
      { name: 'framework', type: 'list', message: '该项目使用的前端框架是什么？', choices: ['Vue', 'React', 'Angular'] }
    ]);

    const pkgManager = detectPackageManager();
    console.log(chalk.blue('使用包管理器：'), pkgManager);

    // Router
    const { installRouter } = await inquirer.prompt([
      { name: 'installRouter', type: 'confirm', message: `是否安装 ${framework} 的路由？` }
    ]);

    if (installRouter) {
      await installPackages(dest, pkgManager, framework, 'router');
    }

    // TypeScript
    const { installTS } = await inquirer.prompt([
      { name: 'installTS', type: 'confirm', message: '是否将项目转换为 TypeScript 项目？' }
    ]);
    if (installTS) {
      await installPackages(dest, pkgManager, framework, 'typescript');
    }

    // ESLint
    const { installESLint } = await inquirer.prompt([
      { name: 'installESLint', type: 'confirm', message: '是否安装 ESLint 进行代码规范检查？' }
    ]);
    if (installESLint) {
      await installPackages(dest, pkgManager, framework, 'eslint');
    }

    console.log(chalk.green('所有操作完成。祝编码愉快！'));
  } catch (err) {
    spinner.fail('操作失败：' + err.message);
    console.error(err);
  }
}

program
  .command('init')
  .description('初始化项目并可交互式选择克隆远程仓库与安装前端特性')
  .option('-p, --project-name <name>', '项目名称')
  .option('-r, --repo <url>', '远程仓库 URL')
  .action(async (opts) => {
    await runInteractiveFlow(opts.repo, undefined, opts.projectName);
  });

program
  .command('clone')
  .description('克隆远程仓库到本地，并提供克隆失败时的常见说明')
  .option('-r, --repo <url>', '远程仓库 URL')
  .action(async (opts) => {
    const repoUrl = opts.repo;
    if (!repoUrl) {
      console.error(chalk.red('请通过 `--repo` 提供远程仓库 URL，例如：frontend-cli clone -r https://github.com/user/repo.git'));
      process.exit(1);
    }
    const spinner = ora('正在克隆仓库...').start();
    try {
      const dest = await cloneRepo(repoUrl, undefined, (progress) => {
        spinner.text = `克隆进度：${progress}`;
      });
      spinner.succeed('仓库克隆完成：' + dest);
      console.log(chalk.green('提示：'));
      console.log('- 如果克隆失败，检查仓库 URL 是否正确，或是否需要 SSH Key / 访问权限。');
      console.log('- 若使用私有仓库，可考虑设置 SSH Key 或使用带令牌的 HTTPS URL（注意安全）。');
      console.log('- 若目标目录已存在，请先备份或使用空目录。');
    } catch (err) {
      spinner.fail('克隆失败：' + err.message);
      console.error(chalk.yellow('常见原因：'));
      console.error('- 未安装 Git：请安装 https://git-scm.com/');
      console.error('- 权限问题：检查 SSH Key 或仓库访问权限');
      console.error('- URL 错误：确认仓库地址正确');
      process.exit(1);
    }
  });

// 保持兼容：无子命令则进入交互式 init
if (!process.argv.slice(2).length) {
  runInteractiveFlow().catch(err => {
    console.error(err);
    process.exit(1);
  });
} else {
  program.parse(process.argv);
}
