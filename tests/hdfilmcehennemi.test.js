const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../providers/hdfilmcehennemi.js'), 'utf8');
const site = 'https://www.hdfilmcehennemi.is';
const iframe = 'https://hdfilmcehennemi.mobi/video/embed/test/';
const stream = 'https://media.example.test/master.m3u8';
const encoded = Buffer.from(stream).toString('base64');
const embedHtml = `function dc_test(parts) {\n let result = parts.join(''); result = atob(result);\n}\nvar s_test = dc_test(["${encoded}"]);\n tracks: [{"file":"/caption.vtt","kind":"captions","label":"Turkish"}]`;
const playlist = '#EXTM3U\n#EXT-X-MEDIA:TYPE=AUDIO,NAME="Turkish",LANGUAGE="tr",URI="tr.m3u8"\n#EXT-X-MEDIA:TYPE=AUDIO,NAME="Original",LANGUAGE="en",URI="en.m3u8"\n';

function fixture(movie) {
    const requests = [];
    const pages = new Map();
    const dom = new Map();
    const wrap = item => ({attr: key => item.attrs?.[key], text: () => item.text || '', html: () => item.html || ''});
    const cheerio = {load(body) { return selector => {
        if (typeof selector !== 'string') return selector;
        const elements = (dom.get(body) || {})[selector] || [];
        const first = wrap(elements[0] || {});
        return {...first, each: callback => elements.forEach((element,index) => callback(index,wrap(element)))};
    }; }};
    const kind = movie ? 'movie' : 'tv';
    const title = movie ? 'Example Movie' : 'Example Series';
    const id = 'tt0123456';
    const matchedPage = movie ? `${site}/example-movie/` : `${site}/dizi/example-series-izle-13/`;
    const episode = `${site}/dizi/example-series-izle-13/sezon-2/bolum-1`;
    const detail = movie ? matchedPage : episode;
    pages.set(`https://api.themoviedb.org/3/${kind}/123?api_key=placeholder&language=tr-TR&append_to_response=external_ids,alternative_titles`, {
        body:JSON.stringify({title,name:title,original_title:title,original_name:title,release_date:'2020-01-01',first_air_date:'2020-01-01',external_ids:{imdb_id:id}})
    });
    const search = `${site}/search/?q=${id}`;
    pages.set(search,{body:JSON.stringify({results:['matching-card']})});
    dom.set('matching-card',{'a':[{attrs:{href:matchedPage}}],'h4.title':[{text:title}],'.year':[{text:'2020'}],'.type':[{text:movie?'Film':'Dizi'}]});
    if (!movie) {
        pages.set(matchedPage,{body:'series-page'});
        dom.set('series-page',{'a':[
            {attrs:{href:`${site}/dizi/other-series/sezon-2/bolum-1`}},
            {attrs:{href:`${site}/dizi/example-series-izle-13/sezon-1/bolum-1`}},
            {attrs:{href:`${site}/dizi/example-series-izle-13/sezon-2/bolum-10`}},
            {attrs:{href:episode}}
        ]});
    }
    pages.set(detail,{body:'detail-page'});
    dom.set('detail-page',{'iframe':[{attrs:{src:'//hdfilmcehennemi.mobi/video/embed/test/'}}]});
    pages.set(iframe,{body:embedHtml});
    pages.set(stream,{body:playlist});
    const context = vm.createContext({
        module:{exports:{}}, URL, atob, TMDB_API_KEY:'placeholder',
        require(name) { assert.equal(name,'cheerio'); return cheerio; },
        async fetch(url,options={}) {
            requests.push({url,options});
            const page=pages.get(url);
            if (!page) return {ok:false,status:404,url};
            const status=page.status||200;
            return {ok:status===200,status,url:page.redirect||url,text:async()=>page.body,json:async()=>JSON.parse(page.body),browserMedia:page.browserMedia};
        }
    });
    vm.runInContext(source,context);
    return {run: (...args)=>context.module.exports.getStreams(...args),requests,pages,dom,search,detail,matchedPage,episode,id};
}

test('numeric movie ID resolves via user TMDB key and direct HLS master with native headers and subtitles',async()=>{
    const f=fixture(true); const [result]=await f.run('123','movie');
    assert.equal(result.url,stream);
    assert.equal(result.type,'m3u8');
    assert.equal(result.language,'Türkçe / Orijinal');
    assert.equal(result.headers.Referer,'https://hdfilmcehennemi.mobi/');
    assert.equal(result.headers.Origin,'https://hdfilmcehennemi.mobi');
    assert.equal(result.subtitles[0].url,'https://hdfilmcehennemi.mobi/caption.vtt');
    assert.equal(result.subtitles[0].language,'tr');
    assert.equal(f.requests.find(item=>item.url===f.search).options.headers['X-Requested-With'],'fetch');
    assert.ok(f.requests.every(item=>/^https:\/\/(api\.themoviedb\.org|www\.hdfilmcehennemi\.is|hdfilmcehennemi\.mobi|media\.example\.test)\//.test(item.url)));
});

test('series follows exact published season and episode link for the selected series',async()=>{
    const f=fixture(false); const [result]=await f.run('123','tv',2,1);
    assert.equal(result.url,stream);
    const requested=f.requests.map(item=>item.url);
    assert.ok(requested.includes(f.episode));
    assert.ok(!requested.some(url=>url.includes('other-series')||url.includes('bolum-10')||url.includes('sezon-1/')));
});

test('wrong title or content type is rejected before opening page',async()=>{
    const f=fixture(true); f.dom.get('matching-card')['h4.title']=[{text:'Unrelated Movie'}];
    assert.equal((await f.run('123','movie')).length,0);
    assert.ok(!f.requests.some(item=>item.url===f.detail));
});

test('Cloudflare block returns no source and never starts playback lookup',async()=>{
    const f=fixture(true); f.pages.set(f.detail,{status:403,body:'<title>Just a moment...</title>'});
    assert.equal((await f.run(f.id,'movie')).length,0);
    assert.ok(!f.requests.some(item=>item.url===iframe));
    assert.ok(!f.requests.some(item=>item.url.includes('themoviedb')));
});

test('redirect to unrelated content and non-playlist response are rejected',async()=>{
    const f=fixture(true); f.pages.get(f.detail).redirect=site+'/other-movie/';
    assert.equal((await f.run('123','movie')).length,0);
    f.pages.get(f.detail).redirect=f.detail; f.pages.set(stream,{body:'<html>expired</html>'});
    assert.equal((await f.run('123','movie')).length,0);
});

test('browser player metadata supplies actual HLS and tracks when static extraction is unavailable',async()=>{
    const f=fixture(true);
    f.pages.set(iframe,{body:'<html><body>Player</body></html>',browserMedia:[{url:stream,tracks:[{url:'/browser-caption.vtt',label:'Turkish'}]}]});
    const [result]=await f.run('123','movie');
    assert.equal(result.url,stream);
    assert.equal(result.subtitles[0].url,'https://hdfilmcehennemi.mobi/browser-caption.vtt');
    assert.equal(result.subtitles[0].language,'tr');
    assert.equal(f.requests.find(item=>item.url===iframe).options.headers.Referer,f.detail);
});

test('lazy player iframe is found when src contains a placeholder or unrelated host', async () => {
    for (const src of ['about:blank','https://example.test/placeholder']) {
        const f = fixture(true);
        f.dom.set('detail-page',{'iframe':[{attrs:{src,'data-src':'//hdfilmcehennemi.mobi/video/embed/test/'}}]});
        assert.equal((await f.run('123','movie')).length,1);
        assert.ok(!f.requests.some(item=>item.url==='https://example.test/placeholder'));
    }
});

test('IMDb result with combined localized and original title matches numeric TMDB identity', async () => {
    const f = fixture(true);
    f.dom.get('matching-card')['h4.title'] = [{text: 'Localized Name - Example Movie'}];
    const results = await f.run('123', 'movie');
    assert.equal(results.length, 1);
    assert.equal(results[0].url, stream);
});

test('combined title does not override mismatched year or partial title', async () => {
    const f = fixture(true);
    f.dom.get('matching-card')['h4.title'] = [{text: 'Localized Name - Example Movie Returns'}];
    assert.equal((await f.run('123', 'movie')).length, 0);
    f.dom.get('matching-card')['h4.title'] = [{text: 'Localized Name - Example Movie'}];
    f.dom.get('matching-card')['.year'] = [{text: '2016'}];
    assert.equal((await f.run('123', 'movie')).length, 0);
    assert.ok(!f.requests.some(item => item.url === f.detail));
});

// Captured public search-card headings from the December 2026 catalog regression.
const catalogSamples = [
    ["Shogun", ["Shōgun", "Shogun"], 2024, 2023, false],
    ["Avatar", ["Avatar"], 2009, 2009, true],
    ["Başlangıç - Inception", ["Inception"], 2010, 2010, true],
    ["Yıldızlar Arasında - Interstellar", ["Interstellar"], 2014, 2014, true],
    ["Batman Kara Şövalye - The Dark Knight", ["The Dark Knight"], 2008, 2008, true],
    ["Esaretin Bedeli - The Shawshank Redemption", ["The Shawshank Redemption"], 1994, 1994, true],
    ["The Godfather 1 - The Godfather", ["The Godfather"], 1972, 1972, true],
    ["The Matrix", ["The Matrix"], 1999, 1999, true],
    ["Forrest Gump", ["Forrest Gump"], 1994, 1994, true],
    ["Titanik - Titanic", ["Titanic"], 1997, 1997, true],
    ["Batman Kara Şövalye Yükseliyor - The Dark Knight Rises", ["The Dark Knight Rises"], 2012, 2012, true],
    ["Ucuz Roman - Pulp Fiction", ["Pulp Fiction"], 1994, 1994, true],
    ["Yüzüklerin Efendisi Kralın Dönüşü - The Lord of the Rings: The Return of the King", ["The Lord of the Rings: The Return of the King"], 2003, 2003, true],
    ["Yüzüklerin Efendisi Yüzük Kardeşliği - The Lord of the Rings: The Fellowship of the Ring", ["The Lord of the Rings: The Fellowship of the Ring"], 2001, 2001, true],
    ["Başlat Ready Player One - Ready Player One", ["Ready Player One"], 2018, 2018, true],
    ["Mad Max Fury Road - Mad Max: Fury Road", ["Mad Max: Fury Road"], 2015, 2015, true],
    ["Parazit - Parasite", ["Parasite"], 2019, 2019, true],
    ["Blade Runner 2049", ["Blade Runner 2049"], 2017, 2017, true],
    ["Örümcek Adam: Eve Dönüş Yok - Spider-Man: No Way Home", ["Spider-Man: No Way Home"], 2021, 2021, true],
    ["Çöl Gezegeni - Dune - Dune", ["Dune"], 2021, 2021, true],
    ["Dune Çöl Gezegeni Bölüm İki - Dune: Part Two", ["Dune: Part Two"], 2024, 2023, true],
    ["Oppenheimer", ["Oppenheimer"], 2023, 2023, true],
    ["Barbie", ["Barbie"], 2023, 2023, true],
    ["John Wick", ["John Wick"], 2014, 2014, true],
    ["Top Gun Maverick - Top Gun: Maverick", ["Top Gun: Maverick"], 2022, 2021, true],
    ["Galaksinin Koruyucuları 3 - Guardians of the Galaxy Volume 3", ["Guardians of the Galaxy Vol. 3", "Galaksinin Koruyucuları 3"], 2023, 2023, true],
    ["Spider-Man: Across the Spider-Verse", ["Spider-Man: Across the Spider-Verse"], 2023, 2023, true],
    ["Komşum Totoro - My Neighbor Totoro", ["My Neighbor Totoro"], 1988, 1988, true],
    ["Ruhların Kaçışı - Spirited Away", ["Spirited Away"], 2001, 2001, true],
    ["Odyssey - The Odyssey", ["The Odyssey"], 2026, 2026, true],
    ["Jurassic Park 1 - Jurassic Park", ["Jurassic Park"], 1993, 1993, true],
    ["Breaking Bad", ["Breaking Bad"], 2008, 2008, false],
    ["Taht Oyunları - Game of Thrones", ["Game of Thrones"], 2011, 2011, false],
    ["Stranger Things", ["Stranger Things"], 2016, 2016, false],
    ["Better Call Saul", ["Better Call Saul"], 2015, 2015, false],
    ["Çernobil", ["Chernobyl", "Çernobil"], 2019, 2019, false],
    ["Sherlock", ["Sherlock"], 2010, 2010, false],
    ["The Office", ["The Office"], 2005, 2005, false],
    ["Rick ve Morty - Rick and Morty", ["Rick and Morty"], 2013, 2013, false],
    ["Peaky Blinders", ["Peaky Blinders"], 2013, 2013, false],
    ["The Boys", ["The Boys"], 2019, 2019, false],
    ["The Last of Us", ["The Last of Us"], 2023, 2022, false],
    ["Severance", ["Severance"], 2022, 2022, false],
    ["House of the Dragon", ["House of the Dragon"], 2022, 2022, false],
    ["The Witcher", ["The Witcher"], 2019, 2019, false],
    ["The Wire", ["The Wire"], 2002, 2002, false],
    ["Supernatural - Doğaüstü", ["Supernatural"], 2005, 2005, false],
    ["La Casa De Papel - Money Heist", ["Money Heist", "La casa de papel"], 2017, 2017, false],
    ["Squid Game", ["Squid Game"], 2021, 2021, false],
    ["Black Mirror", ["Black Mirror"], 2011, 2011, false],
    ["Lost", ["Lost"], 2004, 2004, false]
];

function setCatalogIdentity(f, names, year, title, cardYear, kind) {
    const metadataUrl = [...f.pages.keys()].find(url => url.startsWith('https://api.themoviedb.org/'));
    const data = {
        title:names[0], name:names[0], original_title:names.at(-1), original_name:names.at(-1),
        release_date:year+'-01-01', first_air_date:year+'-01-01', external_ids:{imdb_id:f.id},
        alternative_titles:{titles:names.map(name => ({iso_3166_1:'TR',title:name}))}
    };
    f.pages.set(metadataUrl, {body:JSON.stringify(data)});
    const card = f.dom.get('matching-card');
    card['h4.title'] = [{text:title}];
    card['.year'] = [{text:String(cardYear)}];
    card['.type'] = [{text:kind}];
}

for (const [title,names,year,cardYear,movie] of catalogSamples) {
    test('catalog title: ' + title, async () => {
        const f = fixture(movie);
        setCatalogIdentity(f, names, year, title, cardYear, movie ? 'Film' : 'Dizi');
        const results = await f.run('123',movie?'movie':'tv',2,1);
        assert.equal(results.length,1);
    });

    test('catalog rejects conflicting identity: ' + title, async () => {
        const f = fixture(movie);
        const kind = movie ? 'movie' : 'tv';
        const cardType = movie ? 'Film' : 'Dizi';
        setCatalogIdentity(f,names,year,names[0] + ' Returns',cardYear,cardType);
        assert.equal((await f.run('123',kind,2,1)).length,0);
        setCatalogIdentity(f,names,year,title,year-5,cardType);
        assert.equal((await f.run('123',kind,2,1)).length,0);
        setCatalogIdentity(f,names,year,title,cardYear,movie?'Dizi':'Film');
        f.dom.get('matching-card')['a'] = [{attrs:{href:movie ? `${site}/dizi/other/` : `${site}/other/`}}];
        assert.equal((await f.run('123',kind,2,1)).length,0);
        assert.ok(!f.requests.some(item => item.url === f.detail));
    });
}

test('multi-part translations, punctuation and non-Latin originals preserve exact identity', async () => {
    const cases = [
        ['Yerelleştirilmiş Ad - Example Movie - Chapter Two', ['Example Movie - Chapter Two']],
        ['Example Movie — Chapter Two — Yerelleştirilmiş Ad', ['Example Movie: Chapter Two']],
        ['Komşum Totoro - となりのトトロ', ['となりのトトロ']],
        ['Parazit - 기생충', ['기생충']],
        ['Ruhların Kaçışı - 千と千尋の神隠し', ['千と千尋の神隠し']],
        ['Shogun - Shōgun', ['Shōgun']]
    ];
    for (const [title,names] of cases) {
        const f = fixture(true);
        setCatalogIdentity(f,names,2020,title,2020,'Film');
        assert.equal((await f.run('123','movie')).length,1,title);
    }
});

test('unrelated international title and wrong release year cannot pass matching', async () => {
    const f = fixture(true);
    setCatalogIdentity(f,['기생충'],2020,'오징어 게임',2020,'Film');
    assert.equal((await f.run('123','movie')).length,0);
    setCatalogIdentity(f,['Example Movie - Chapter Two'],2020,'Localized - Example Movie - Chapter Two',2010,'Film');
    assert.equal((await f.run('123','movie')).length,0);
    assert.ok(!f.requests.some(item => item.url === f.detail));
});

test('ambiguous duplicate IMDb search cards never guess the page', async () => {
    const f = fixture(true);
    f.pages.set(f.search,{body:JSON.stringify({results:['matching-card','duplicate-card']})});
    f.dom.set('duplicate-card',{
        'a':[{attrs:{href:`${site}/another-movie/`}}],
        'h4.title':[{text:'Example Movie'}], '.year':[{text:'2020'}], '.type':[{text:'Film'}]
    });
    assert.equal((await f.run('123','movie')).length,0);
    assert.ok(!f.requests.some(item => item.url === f.detail));
});

test('missing IMDb catalog entry does not fall back to an unrelated title', async () => {
    const f = fixture(false);
    f.pages.set(f.search,{body:JSON.stringify({results:[]})});
    assert.equal((await f.run('123','tv',2,1)).length,0);
    assert.ok(!f.requests.some(item => item.url === f.detail));
});

test('matched detail without a published player has no playable source', async () => {
    const f = fixture(true);
    f.dom.set('detail-page',{});
    assert.equal((await f.run('123','movie')).length,0);
    assert.ok(!f.requests.some(item => item.url === iframe));
});
