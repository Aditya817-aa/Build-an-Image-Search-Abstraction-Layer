// Image Search Abstraction Layer
// Usage: set environment variable UNSPLASH_ACCESS_KEY to your Unsplash Access Key
// Run: npm install then node image-search-server.js

const express = require('express');
const fetch = require('node-fetch');
const fs = require('fs');
const path = require('path');
const app = express();
const PORT = process.env.PORT || 3000;
const ACCESS_KEY = process.env.UNSPLASH_ACCESS_KEY || '2aGUgtYsd16LABT0L0VK3xA22RqGIV5KPu1v8ldY-SQ';
const RECENT_FILE = path.join(__dirname, 'recent.json');

// ensure recent file exists
if(!fs.existsSync(RECENT_FILE)) fs.writeFileSync(RECENT_FILE, '[]', 'utf8');

app.use(express.static('public'));
app.use(express.json());

// simple CORS for demo (if you host separately)
app.use((req,res,next)=>{
  res.header('Access-Control-Allow-Origin','*');
  res.header('Access-Control-Allow-Headers','Origin, X-Requested-With, Content-Type, Accept');
  next();
});

function addRecent(term){
  try{
    const raw = fs.readFileSync(RECENT_FILE,'utf8')||'[]';
    const arr = JSON.parse(raw);
    arr.unshift({term, when: new Date().toISOString()});
    // keep unique most recent — remove duplicates of same term (case-insensitive)
    const seen = new Set();
    const pruned = [];
    for(const it of arr){
      const key = it.term.trim().toLowerCase();
      if(!seen.has(key)){
        pruned.push(it);
        seen.add(key);
      }
      if(pruned.length >= 10) break;
    }
    fs.writeFileSync(RECENT_FILE, JSON.stringify(pruned, null, 2), 'utf8');
  }catch(err){
    console.error('Failed to write recent file', err);
  }
}

app.get('/api/recent', (req,res)=>{
  try{
    const raw = fs.readFileSync(RECENT_FILE,'utf8')||'[]';
    const arr = JSON.parse(raw);
    res.json(arr);
  }catch(err){
    res.status(500).json({error:'failed to read recent searches'});
  }
});

app.get('/api/imagesearch/:query', async (req,res)=>{
  const q = req.params.query;
  const page = parseInt(req.query.page) || 1;

  if(!q || !q.trim()) return res.status(400).json({error:'query required'});

  // record the search (async, don't block response)
  addRecent(q);

  // If no Unsplash key provided, return a helpful error explaining how to obtain one
  if(!ACCESS_KEY){
    return res.status(500).json({
      error: 'UNSPLASH_ACCESS_KEY not set. Obtain an Unsplash Access Key and set the UNSPLASH_ACCESS_KEY environment variable before starting the server. See README.'
    });
  }

  try{
    const perPage = 10;
    const url = `https://api.unsplash.com/search/photos?page=${page}&per_page=${perPage}&query=${encodeURIComponent(q)}`;
    const r = await fetch(url, { headers: { 'Authorization': `Client-ID ${ACCESS_KEY}` } });
    if(!r.ok) return res.status(502).json({error:'upstream API error', status:r.status});
    const data = await r.json();

    const results = (data.results || []).map(item=>({
      url: item.urls.full || item.links.html,
      thumbnail: item.urls.thumb,
      description: item.alt_description || item.description || '',
      page: item.links.html,
      author: item.user && item.user.name ? item.user.name : ''
    }));

    res.json({query: q, page, results});
  }catch(err){
    console.error(err);
    res.status(500).json({error:'server error'});
  }
});

// simple homepage that points to API docs
app.get('/', (req,res)=>{
  res.sendFile(path.join(__dirname,'public','index.html'));
});

app.listen(PORT, ()=>{
  console.log(`Image Search Abstraction Layer running on port ${PORT}`);
});
