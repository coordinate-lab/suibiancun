const open=()=>chrome.tabs.create({url:chrome.runtime.getURL('list.html')})
chrome.action.onClicked.addListener(open)
chrome.runtime.onMessage.addListener(m=>{if(m==='list')open()})
