@echo off
setlocal
cd /d "%~dp0"
where java >nul 2>&1
if errorlevel 1 (
 echo Java 21 veya ustu gerekiyor. Adoptium Temurin 21 JRE kurup tekrar deneyin.
 pause
 exit /b 1
)
if not exist AuditFlow.jar (
 echo AuditFlow.jar bulunamadi. ZIP dosyasini tamamen cikarin.
 pause
 exit /b 1
)
echo Tarayici acilmazsa http://127.0.0.1:8787 adresine gidin.
echo Durdurmak icin bu pencerede Ctrl+C kullanin.
start "" /b powershell.exe -NoProfile -Command "for($i=0;$i -lt 45;$i++){Start-Sleep 1;try{$r=Invoke-WebRequest -UseBasicParsing 'http://127.0.0.1:8787/' -TimeoutSec 2;if($r.Content.Contains('AuditFlow')){Start-Process 'http://127.0.0.1:8787/';break}}catch{}}"
java -jar AuditFlow.jar
pause
