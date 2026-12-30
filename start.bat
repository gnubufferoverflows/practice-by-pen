@echo off
rem Starts Practice by pen and opens it in the browser. Close this window to stop it.
cd /d "%~dp0"
for %%P in ("py -3" "python" "python3") do (
  %%~P -c "import sys; sys.exit(sys.version_info < (3, 9))" >nul 2>nul && (
    %%~P pen.py serve --open %*
    goto end
  )
)
echo Python 3.9 or newer is not on this computer. You can get it from https://www.python.org/downloads/
:end
pause
