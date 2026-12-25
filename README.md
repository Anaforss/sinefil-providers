# Sinefil Sources

Sinefil için sağlayıcı (kaynak) paketi, sürüm 1.0.40.

## İçe aktarma
Sinefil > Eklentiler > Sağlayıcı deposu ekle alanına şu adresi girin:

`https://raw.githubusercontent.com/Anaforss/sinefil-providers/main/manifest.json`

## Dizibal gecikmesi (1.0.39, 2026-12-25)

Dizibal 1.4.2, Sinefil içinde zamanlayıcı kurmaz. Sinefil 1.1.72 ve öncesi, eklentinin iptal ettiği zamanlayıcıların da dolmasını beklediği için 1 saniyede hazır olan sonuç 15 saniye geç geliyor, dublaj araması da onu atıyordu. Kurulu 1.1.72'nin motorunda denendi: Dark, Silo ve Inception'da 1.4.1 hiç çıkmadı, 1.4.2 üçünde de 2-4 saniyede çıktı.

## Dizibal yeni adresi (1.0.37, 2026-12-25)

Dizibal 1.4.1, sitenin yeni adresi dizibal.icu'yu kullanır; eski dizibal.org yanıt vermiyor (522). Sitenin arama yanıtı da değiştiği için uyarlandı: yıl artık `year` alanından okunur ve ±1 tutmalıdır, kartın ikinci adı (`alt`) da eşleşir, dizi isteğinde `anime` sonuçlarına da bakılır. Yılı birebir tutan yapım varken aynı adlı komşu yılın yapımı açılmaz (Baba 1972 / 1971). 13 canlı denemenin 11'inde akış ve ilk video parçası açıldı, ikisi sitede bulunamadı (Yalı Çapkını, One Piece 1999). Canlı eşleşme denetiminde 7 doğru, 0 yanlış; TMDB ad ve yılları elle girildi. Uygulama içi oynatma ayrıca denenmedi.

## TV2 bölüm araması (1.0.35)

TV2 1.0.27, aramada doğrudan dizi kartı çıkmadığında aynı adlı bölüm kartından dizi arşivine ulaşır. Bölüm listesi tarih sırasına göre sayfalanır ve yalnızca istenen bölüm bağlantısı seçilir. İkinci ve sonraki sezonlar toplam bölüm numarasıyla eşleştirilir. Sihirli Annem, Yalan Dünya, Arka Sokaklar ve Yaprak Dökümü için sekiz canlı kaynak erişimi senaryosu doğrulandı.

## Güncel ana liste (1.0.40)

Ana manifest 11 sağlayıcı içerir: Vidmody, DiziLife, Dizibal, ATV, TV2, SelcukFlix, StarTV, HDFilmCehennemi, HDFilmCehennemi2, TurkceCizgi ve YabancıDizi. Animeye özel sağlayıcılar seçilmedi. ATV, TV2 ve StarTV kanalın dizi arşivlerini arar. TurkceCizgi Türkçe çizgi film arşividir.

SineWix 1.0.40'ta ana listeden çıkarıldı, tam katalogda duruyor. Paneli, depoda bulunmayan bir anahtar istediği için her aramada 403 veriyordu. 2026-12-25'te GitHub'daki yirmi kopyaya bakıldı: güncel olanlar SineWix uygulamasının gizli anahtarını kullanıyor, anahtarsız olanların adresleri kapanmış.

YabancıDizi kullanıcı isteğiyle eklendi. YabancıDizi 1.8.43 yalnızca Türkçe dublajlı kaynağı getirir; dublajı olmayan bölümde boş döner. Uygulamada kaynak getirdiğini kullanıcı bildirdi, ama sitesi zaman zaman Cloudflare doğrulaması isteyebilir. Bu korumalar aşılmaz.

HDFilmCehennemi 1.0.3 ana listeden kurulabilir. WebView desteği Sinefil Sources kimliğini tanıyan bir Sinefil sürümü gerektirir.

Sinefil ve BigBull kataloglarında toplam 195 sağlayıcı incelendi. 501 ilk tarama ve 686 ayrıntılı doğrulama senaryosu planlandı. 23 ayrıntılı deneme hız sınırı nedeniyle atlandı. Beş yeni BigBull sağlayıcısı gerçek QuickJS çalışma zamanında erişilebilir medya kaynağı verdi. Kaynak erişimi ve tam oynatma ayrı doğrulamalardır.

Beş yeni sağlayıcının MIT lisansı ve tam kaynak SHA-256 değerleri `SOURCES.json` ile `LICENSES/bigbullapp-cs.LICENSE` içinde korunur. 52 sağlayıcının tamamı `manifest.all-sources.json` içinde yer alır.

## Önceki daraltılmış ana liste (1.0.33, 2026-12-22)
Bu sürümde varsayılan `manifest.json` 6 sağlayıcı içeriyordu: Vidmody, DiziLife, Dizibal, HDFilmCehennemi, DiziPod ve ÇizgiMax. Diğer 41 sağlayıcı tam katalogda korunmuştu.

Seçim ölçüme dayanır: 96 yapım (46 film, 50 dizi; 29'u yerli) denendi, akış listesinin ve ilk video parçasının açıldığı kontrol edildi. Bu, uygulama içi oynatma kabulü değildir.
- Vidmody 69, DiziLife 65, Dizibal 58, DiziPod 36 yapımda akış verdi. Dördü birlikte 86 yapımı karşılar; denenen bütün sağlayıcıların toplamı 87'dir (fark: Arka Sokaklar, yalnızca Anthology Dizi).
- HDFilmDelisi, SinemaCX, M3U Birleşik ve Anthology M3U, Vidmody ile aynı video sunucusunu kullanır.
- Yerli dizilerin çoğu yalnızca Dizibal'da bulundu. Denenen 20 yerli diziden 9'u hiçbir sağlayıcıda çıkmadı (ör. Yargı, Ezel, Kuruluş: Osman).
- ÇizgiMax ayrı denenen 8 çizgi filmin 5'inde akış verdi; diğer dört kaynaktan yalnızca DiziPod birini buldu.
- DiziLife 1.0.1: eşleşme artık ad birebir ve yıl ±1 ister. Önceden aynı adlı başka yılın filmini açabiliyordu.
- HDFilmCehennemi kullanıcı isteğiyle eklendi. Site bot doğrulaması istediğinde kaynak dönmez; ölçümde düz isteklerle akış alınamadı.

## Dürüst durum
- Dizi araması bazı sağlayıcılarda benzer addaki ilk sonucu veya başka sezondaki aynı bölüm numarasını seçebiliyordu. 1.0.27, bu yollarda ad, sezon ve bölüm eşleşmesini sıkılaştırır. YouTube yedekleri bölüm başlığını karşılaştırır ve sunulan en yüksek sesli MP4 kalitesini seçer.
- FilmMakinesi, CinemaCity, SezonlukDizi, SineWix, RecTV, NetMirror ve YouTube Dizi & Film tam katalogda korunuyor. TvDiziler kaldırıldı. Animeye özel kaynaklar geri eklenmedi. Lanettirr servisi gerekmez. TMDB ile eşleştirme yapan sağlayıcılar için TMDB API anahtarı gerekir.
- `manifest.all-sources.json` 52 benzersiz kaynağı `enabled: true` ile listeler. Her biri doğrudan `providers/` altında tek JS dosyasıdır; kaynak depolarına göre alt klasör yoktur. Aynı oynatıcıyı kullanıp farklı katalog sunan kaynaklar ayrı kaldı. Eşlemeler ve kaldırılan dosyaların geçmişteki konumu `CANONICAL.json` içinde kayıtlıdır. `manifest.alternates.json` artık yayımlanmıyor. Bu değişiklik canlı oynatma doğrulaması değildir.
- Doğrulama durumu sağlayıcıya ve denenen başlığa göre değişir.
- `manifest.verified.json`: testlerde akış üreten veya erişimi doğrulanan 12 sağlayıcı. `manifest.quarantine.json`: 40 kısmi veya doğrulanmamış sağlayıcı.
- HDFilmCehennemi2 1.0.28, hdfilmcehennemi2.biz üzerinden film ve dizilere erişir. Farklı sezonlarda doğru bölüm sayfasını bulur. Oynatıcı verisi olmayan sayfalarda kaynak dönmez.
- Sağlayıcıların ortak ayarları ile hazır M3U listeleri Sinefil Sources deposundan okunur. Film, dizi ve kanal oynatma adreslerinin çalışması yayıncı sunucularına bağlıdır.
- Gömülü kimlik bilgileri/istemci anahtarları kaldırıldı; gerekirse çağıran `globalThis.*` ile sağlar (ör. TMDB_API_KEY, YOUTUBE_API_KEY). Anahtarsız kalan sağlayıcılar tam çalışmayabilir.
- PuhuTV, Anthology Dizi ve CinemaCity içindeki sabit üçüncü taraf anahtar/oturum bilgileri kaldırıldı. Bu bilgileri zorunlu tutan yollar kaynak döndürmeyebilir; canlı oynatma doğrulanmadı.
- YouTube Dizi & Film 1.8.40: Sunulan HLS/DASH manifesti varsa kalite Auto, yoksa doğrudan sunulan en yüksek sesli MP4 seçilir. Yalnızca 360p sesli akış varsa sonuç 360p kalır. Seçim testleri temsili yanıtlara dayanır; Tosun Paşa'da canlı HD oynatma doğrulanmadı.

## Doğru eşleşme kuralı ve canlı denetim (1.0.23, 2026-12-04)
Bütün sağlayıcılar aynı kurala bağlandı: bir arama sonucu ancak (1) adı yapımın Türkçe ya da özgün adıyla birebir aynıysa (iki dilli kartlarda her parçası), (2) yılı biliniyorsa ±1 tutuyorsa, (3) türü doğruysa (dizi isterken film değil) kabul edilir. "İçinde geçiyor", "ilk sonucu al", tahmini adrese gitme ve site yönlendirmesini kabul etme yolları kaldırıldı; emin olunamayan durumda kaynak dönmez.

Bu turda düzeltilenler (ilk denetimde gerçekten yanlış açanlar):
- DiziMom 1.8.40: Inception → "X-Men Başlangıç: Wolverine", Kara Şövalye → "Kara Şövalye Yükseliyor", Baba → "Baba 3". Artık ad + yıl. (Filmlerin bir kısmında sitenin oynatıcısı "Video bulunamadı" diyor; o filmler boş döner.)
- LiderFilm 1.8.40: Inception → "Başlangıç" (2020), Baba → "Baba – The Father" (2020); ilk sonuca da düşüyordu. Artık yıl ve özgün ad karşılaştırılır.
- DiziPod 1.8.40: Baba (The Godfather) → "The Godfather Part II"; en yüksek puanlı herhangi bir aday kabul ediliyordu.
- KültFilmler 1.8.41: Baba → "The Father – Baba" (2020). İki dilli adın her parçası tutmalı.
- HDFilmİzle 1.8.41: Baba → "Baba" (2020); yılı tutmayan kart elenir.
- JetFilmizle 1.0.2: site bilinmeyen adresi başka filme yönlendiriyordu (the-matrix → the-matrix-resurrections); yönlendirilen sayfa kabul edilmez.
- HDFilmDelisi 1.8.40: dizi için film sitesinde arama yapılmaz (Breaking Bad → El Camino eklenebiliyordu); film aramasında ad birebir ve IMDb kimliği tutmalı.

**Canlı denetim:** `TMDB_API_KEY=... node tests/live_match_audit.js [sağlayıcı ...]` her sağlayıcıyı tuzaklı yapımlarla (aynı adlı başka filmler, devam filmleri, adında yaygın kelime geçen diziler, sitede olmayan yapımlar) çağırır ve sağlayıcının açtığı sayfanın adresini yapımın adlarıyla karşılaştırır; yanlış varsa çıkış kodu 1'dir. Ağ ve TMDB anahtarı gerektirdiği için CI'da çalışmaz; bir sağlayıcı değiştirildiğinde elle çalıştırılmalı. 1.0.23 itibarıyla sonuç: 77 doğru, 0 yanlış.

## Yanlış içerik düzeltmeleri (1.0.22, 2026-12-04)
Kullanıcı bildirimi: dizi açıp kaynak seçince alakasız diziler açılıyordu. 21 dizi sağlayıcısı 10 diziyle (sitede olan ve olmayan) denendi, açılan sayfanın istenen yapım olup olmadığına bakıldı.
- HDFilmİzle 1.8.40 ve SinemaCX 1.8.40 yalnızca film sitesi; dizi isteğinde dizinin TMDB numarasını film numarası gibi kullanıp aynı numaralı alakasız filmi açıyordu (Breaking Bad 1396 → "Ayna"). Artık yalnızca film (`supportedTypes: movie`). SinemaCX ayrıca bulamadığı yapım için tahmini `/film/<ad>/` adresine gidiyor, site de bunu başka filme yönlendiriyordu (Peep Show → Need for Speed); bu yol kaldırıldı.
- DiziBak 1.8.40 ve DiziBox 1.8.40: adın içinde geçmesi yetiyordu (Dark → "Corregidora: The Darkest Night…", "A Tale Dark & Grimm"; Friends → "Friends Sex and Games"). Artık adı aynı olan dizi seçilir.
- SetFilmİzle 1.8.40: adı aynı olan birden çok yapımda yıl da karşılaştırılır (Başlangıç 2010 / 2023); bulunamayan bölüm için dizinin başka bölümü verilmez; dizi isterken film sonucuna düşülmez.
- KültFilmler 1.8.40 ve JetFilmizle 1.0.1: eşleşme yoksa ilk arama sonucu açılmaz (Friends → Goodfellas). KültFilmler'in "Inception – Başlangıç" biçimli adları tireyle ayrılarak karşılaştırılır.
- HDFilmDelisi doğru: dizi isteğinde film sayfasını açsa da akışı IMDb kimliğiyle doğru bölümden alıyor.

## Sağlık taraması (1.0.21, 2026-12-04)
Her sağlayıcı, sitenin gerçekten barındırdığı bir içerikle tek tek denendi; akış adresinin ve ilk HLS parçasının açıldığı kontrol edildi. Değişen 7 sağlayıcı Sinefil'in kendi QuickJS eklenti motorunda da çalıştırıldı. Bu, uygulama içi oynatma kabulü değildir.

**Düzeltilenler**
- Film Ekseni 1.1.0: site filmekseni.pro'ya ve yeni altyapıya taşındı. Arama `/api/search`, video listesi sayfadaki `videoPlayerData` içinde, akış EksenLoad HLS (1080p).
- DiziYou 1.8.40: arama sonuçları yeni kart yapısından okunuyor; bölümler yeni `dzembed.php` oynatıcısından geliyor (dublaj + orijinal ses tek HLS'te, TR/EN altyazı).
- YabancıDizi 1.8.40: dizi bölümü isterken film sonucunu seçmiyor (ör. Breaking Bad → El Camino).
- DDizi, TrDiziİzle, TvDiziler 1.8.40 ve Anthology Dizi 1.8.41: yalnızca Türk yapımlarında kaynak döner. Önceden yabancı yapımlarda adı tutan alakasız YouTube videoları dönüyordu (Inception → TRT Çocuk "SER-a 1. Bölüm: Başlangıç").

**Çalışıyor (kendi içerikleriyle):** DiziBox, YabancıDizi, DiziBak/DiziMom (yalnız dizi), JetFilmizle/KültFilmler (yalnız film) ve canlı TV/M3U katalogları. İlk taramada boş görünmeleri, denenen yapımın sitede olmamasındandı.

**Site tarafında bozuk; sağlayıcıda düzeltilecek bir şey yok:** ÇizgiMax (sunucu 502), HDFilmİzle (video sunucusu alan adları DNS'te yok), 666FilmIzle ve WebteIzle (alan adları satılık/park), MoOnCrOwN M3U film listesi (adreslerin neredeyse tamamı artık var olmayan vidmody.com'a gidiyor; aynı filmler Vidmody sağlayıcısında çalışıyor).

**Bilinçli olarak düzeltilmeyenler:** FilmMakinesi, CinemaCity, FullHDFilmizlesene ve WebteIzle'nin olası yeni adresi Cloudflare bot doğrulaması ister. SezonlukDizi kaynakları reCAPTCHA ve bot engelli oynatıcı arkasında. ÇizgiVeDizi, indirme tespiti ve IP engeli olan şifreli bir oynatıcıya geçti. PuhuTV ve Sinewix gizli yayıncı/panel kimlik bilgisi ister (depodan bilerek kaldırıldı). RecTV API'si Cloudflare Access girişine kapandı. NetMirror kimlik doğrulamasını atlatarak çalışıyor ve sunucusu 403 veriyor. Bu korumalar aşılmaz.

**YouTube kalitesi:** YouTube sesli tek parça akışı yalnızca 360p veriyor; 720p ve üstü ayrı görüntü/ses akışı olarak gelir ve YouTube'un bot korumasına (PO token) takılır. YouTube tabanlı sağlayıcılar bu yüzden çoğu videoda 360p kalır.

## ÇizgiMax kalite seçimi (1.0.4)
Dzen DASH MPD'sindeki **gerçek** video yükseklikleri ayrı kaynak girişi olarak sunulur (ör. Auto, 1080p, 720p); yalnızca MPD'de bulunan yükseklikler listelenir. Seçim, URL parçası `#sinefil-video-height=H` ile istenir ve **oynatıcının** (native köprü) o yükseklikteki video track'ini seçmesiyle uygulanır; ses track'i korunur. **Bunun çalışması için uygulamanın yeni sürümü gerekir**; eski uygulamada parça yok sayılır ve her giriş Auto gibi oynar.

## ÇizgiMax hız (1.0.5)
Tercih edilen Dzen sunucusu (etiket önceliği; asıl tür yönlendirme sonrası ana makineden doğrulanır) geçerli MPD ve gerçek kalitelerle sonuç verince sağlayıcı **hemen döner**; Vidmoly yalnızca Dzen başarısız olursa istenir. Bu, kaynak listesinin gelme süresini kısaltır; videonun tıklamadan sonra başlama süresini değiştirmez ve tüm videoların daha hızlı açılacağı anlamına gelmez. Kalite seçimi için yeni Sinefil sürümü gerekliliği değişmedi.

## Kaynak ve izinler
Özgün depo/SHA ve vendor SHA-256 değerleri `SOURCES.json` içindedir; lisanslar `LICENSES/`, izin kaydı `PERMISSIONS.md`. Kod ilgili özgün sahiplerine aittir; bu depo genel bir lisans vermez.

## Sağlayıcı ayarları ve M3U kopyaları

- `config.json` ortak site adreslerini içerir. Kimlik bilgileri, API anahtarları ve oturum verileri kopyalanmaz. Site adresi değiştiğinde ayarı bu dosyada güncelleyin.
- Anthology kanal listesi ve logoları `bundle/` altında, diğer M3U kopyaları `bundle/playlists/` altında tutulur. Büyük listeler, Sinefil'in HTTP yanıt sınırına sığacak boyutlarda ve M3U kayıtlarının bütünlüğü korunarak bölünür. Bunlar katalog ve bağlantı verileridir. Video ve ses dosyaları yayıncı sunucularından gelir.
- Liste yenilerken her parçanın ilişkili kaynak sürümünü ve SHA-256 değerini `ASSETS.json` içinde güncelleyin. Parça sayısı değişirse ilgili sağlayıcının parça adreslerini de güncelleyin.

## ÇizgiMax çizgi film kataloğu (1.0.8)
- Arama artık sitenin tam arama sayfasından yapılır. Hızlı öneri API'si en fazla 5 sonuç ve yalnız Türkçe ad veriyordu; TMDB'nin Türkçe adı sitenin adından farklıysa ("Aslan Koruyucular" / "The Lion Guard") dizi bulunamıyordu. Tam arama sayfasındaki İngilizce/özgün ad ve yıl da karşılaştırılır.
- Bölüm adresi tahmin edilmez; dizi sayfasındaki sezon ızgarasından okunur. Sitede bölümlerin yaklaşık dörtte biri `-1-sezon-5-bolum-izle/` kalıbına uymuyordu (`-1-s1e5/`, `-sezon-1-bolum-5/`, farklı slug) ve bu dizilerde hiç kaynak çıkmıyordu.
- Site bütün bölümleri tek sezonda düz numarayla tutuyorsa TMDB'nin sezon uzunluklarından mutlak bölüm hesaplanır. Sitede olmayan bir bölüm için başka bölüm açılmaz.
- Site sık istekte 429 veriyor (birkaç dakikalık bekleme); toplu tarama yapılmamalı.

## ÇizgiMax dayanıklılık ve anime adları (1.0.7)
- Site arada arka uç hatası (502/503) veriyor; eklenti artık kısa beklemelerle iki kez daha dener, geçici kesintide "kaynak yok" demez.
- Animelerde TMDB özgün adı Japonca olabiliyor (ör. ナルト); Türkçe çeviri yoksa site Japonca adla aranıp bulunamıyordu. Artık TMDB çevirilerindeki İngilizce ad da aranır.

## ÇizgiMax güncel sayfa ve eşleşme (1.0.6)
- Sitenin önbelleği bölüm sayfasını saatlerce eski tutabiliyordu; içindeki oynatma jetonlarının süresi dolmuş geldiği için bazı dizilerde (ör. Ben 10) hiç kaynak çıkmıyordu. Bölüm sayfası artık önbelleği atlayarak istenir.
- Site önerileri Türkçe ad, ayrı yıl ve İngilizce slug taşıyor: eşleşme ad ya da slug ile yapılır, bilinen yıl TMDB yılıyla ±1 uyumlu olmalı (Ben 10 2016 artık 2005 dizisine değil kendi sayfasına gider).
- Site araması iki nokta vb. içeren adlarda boş dönebiliyor ("Ben 10: Alien Force"); noktalamasız sorgu da denenir.
- Bilinen, düzeltilmeyen: bazı bölümler yalnız Google Drive ya da telif engelli Sibnet sunucusu sunuyor (ör. SüngerBob 1x1, Naruto 1x1); bunlarda kaynak çıkmaz.

## Kaldırılanlar (1.0.11)
FilmModu, DDiziBox ve HDFilmCehennemi kullanıcı isteğiyle depodan kaldırıldı (git geçmişinde durur). HDFilmCehennemi 1.0.33'te yeni bir uygulamayla geri eklendi. Daha önce kurulmuş kopyalar kullanıcının cihazında kalabilir; uygulamadan elle silinebilir.
