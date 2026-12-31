const frame=document.querySelector('iframe');
frame.src=location.hostname==='stuck.test'?'https://screen.test/stalled.html':'https://screen.test/screen.html';
