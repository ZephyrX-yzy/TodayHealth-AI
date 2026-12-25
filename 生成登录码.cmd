@echo off
setlocal
cd /d "%~dp0"
set "NODE_EXE=node"
set "BUNDLED=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if exist "%BUNDLED%" set "NODE_EXE=%BUNDLED%"
"%NODE_EXE%" scripts/signin.js
