const jsdom = require("jsdom");
const { JSDOM } = jsdom;
const fs = require('fs');

async function check() {
  const html = fs.readFileSync('dist/index.html', 'utf8');
  const dom = new JSDOM(html, { runScripts: "dangerously", resources: "usable", url: "http://localhost/" });
  
  dom.window.console.error = (msg, ...args) => {
    console.log("BROWSER ERROR:", msg, ...args);
  };
  
  dom.window.addEventListener("error", (event) => {
    console.log("UNHANDLED ERROR:", event.error);
  });
  
  setTimeout(() => {
    console.log("Root content length:", dom.window.document.getElementById('root').innerHTML.length);
    process.exit(0);
  }, 2000);
}

check();
