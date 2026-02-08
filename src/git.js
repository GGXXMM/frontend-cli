const path = require('path');
const fs = require('fs-extra');
const execa = require('execa');

async function cloneRepo(repoUrl, targetDir, onProgress) {
  if (!repoUrl) throw new Error('没有提供仓库 URL');
  const nameFromUrl = path.basename(repoUrl.replace(/\.git$/, ''));
  const dest = targetDir ? path.resolve(targetDir) : path.resolve(process.cwd(), nameFromUrl);

  // check if git exists
  try {
    await execa.command('git --version');
  } catch (err) {
    throw new Error('系统未安装 git，请先安装 Git： https://git-scm.com/');
  }

  // Ensure destination not exists or is empty
  await fs.ensureDir(dest);
  const files = await fs.readdir(dest);
  if (files.length > 0) {
    throw new Error('目标目录已存在并非空目录：' + dest);
  }

  // Run git clone
  try {
    await execa('git', ['clone', repoUrl, dest], { stdio: 'inherit' });
    // No fine-grained progress available; simulate callback
    if (onProgress) onProgress('100%');
    return dest;
  } catch (err) {
    // Provide helpful messages
    const msg = (err.stderr || err.message || '').toString();
    if (/Authentication failed|Permission denied/.test(msg)) {
      throw new Error('克隆失败：权限不足。请检查 SSH Keys 或仓库访问权限。');
    }
    if (/not found|repository/.test(msg)) {
      throw new Error('克隆失败：仓库不存在或 URL 不正确。');
    }
    throw new Error('克隆失败：' + msg);
  }
}

module.exports = { cloneRepo };
