# Kịch bản thuyết trình – Lecture 1: Introduction and the Boolean Model

> Slide: `lecture1.pdf` (tiếng Anh, giữ nguyên) · Thuyết trình: tiếng Việt · 4 người · ~20–24 phút
>
> **Cách dùng:** mỗi mục ghi **số slide (số ở góc phải dưới)** + **tiêu đề trên slide** → phần **🗣 Nói** là lời thoại gợi ý (đọc tự nhiên, không cần thuộc từng chữ).
> Thuật ngữ tiếng Anh trên slide thì **đọc nguyên tiếng Anh rồi giải thích tiếng Việt**, để người nghe khớp với chữ trên màn hình.

| Người | Slide | Nội dung | Thời lượng |
|---|---|---|---|
| **Người 1** | 1 → 12 | IR là gì, document collection, structured vs unstructured, information need & relevance | ~5 phút |
| **Người 2** | 13 → 21 | Loại nhu cầu thông tin, precision/recall, IR ngày nay, lịch sử, các nhánh IR | ~5 phút |
| **Người 3** | 22 → 31 | Boolean retrieval, ma trận term-document, ví dụ Shakespeare, inverted index | ~6 phút |
| **Người 4** | 32 → 42 | Giao postings list, thuật toán, tối ưu truy vấn, Westlaw, Google, tổng kết | ~6 phút |

---

## 👤 NGƯỜI 1 — Information Retrieval là gì? (slide 1 → 12)

### Slide 1 – *Lecture 1: Introduction and the Boolean Model*
🗣 **Nói:** "Xin chào thầy và các bạn. Nhóm em xin trình bày bài *Introduction and the Boolean Model* — phần mở đầu của môn Information Retrieval, tức là **truy hồi thông tin**. Bài gồm hai phần: thứ nhất là IR là gì và tại sao cần nó; thứ hai là mô hình đơn giản nhất để tìm kiếm — **mô hình Boolean**. Nhóm gồm 4 người: em trình bày phần định nghĩa, bạn [Người 2] nói về đánh giá và lịch sử IR, bạn [Người 3] giới thiệu mô hình Boolean, và bạn [Người 4] trình bày cách xử lý truy vấn trong thực tế."

### Trang Overview (không đánh số)
🗣 **Nói:** "Đây là dàn ý. Phần 1 — *Motivation*: định nghĩa IR và IR phát triển từ xưa đến nay. Phần 2 — *First Boolean Example*: ma trận *term-document incidence*, *inverted index*, cách xử lý truy vấn Boolean và Boolean trong thực tế."

### Slide 2–3 – *What is Information Retrieval?*
> Slide 3 chỉ là hiệu ứng của slide 2 → chuyển nhanh.

🗣 **Nói:** "Theo Manning và cộng sự năm 2008: *Information retrieval is finding material of an unstructured nature that satisfies an information need from within large collections.* Nghĩa là: IR là việc **tìm tài liệu phi cấu trúc, đáp ứng một nhu cầu thông tin, trong một tập dữ liệu rất lớn**. Định nghĩa này có 3 cụm từ khóa — *unstructured*, *information need* và *large collections* — và các slide tiếp theo sẽ lần lượt giải thích từng cụm."

### Slide 4 – *Document Collections* (ảnh phiến đất sét)
🗣 **Nói:** "Trước hết là *collection* — tập tài liệu. Việc tổ chức tài liệu để tìm kiếm không mới. Đây là phiến đất sét — một **danh mục thư viện ở Babylon khoảng 2000–1600 năm trước Công nguyên**. Tức là từ hàng nghìn năm trước con người đã cần 'chỉ mục' để tra cứu."

### Slide 5 – *Document Collections* (Samuel Pepys)
🗣 **Nói:** "Thế kỷ 17, nhà viết nhật ký người Anh Samuel Pepys đã **đánh chỉ mục theo từ khóa** cho thư viện hơn 1000 cuốn sách của ông. Đây chính là ý tưởng cốt lõi của IR: gắn từ khóa để tìm lại tài liệu."

### Slide 6 – *Document Collections* (ảnh thư viện, tủ phiếu)
🗣 **Nói:** "Và đây là thư viện truyền thống với **tủ phiếu mục lục** — mỗi phiếu là một mục trong chỉ mục. Về bản chất, hệ thống tìm kiếm hiện đại chỉ là phiên bản tự động và khổng lồ của chiếc tủ này."

### Slide 7 – *What we mean here by document collections*
🗣 **Nói:** "Định nghĩa đầy đủ hơn: tài liệu *usually documents*, tập dữ liệu *usually stored on computers*. **Document collection** là tập các đơn vị văn bản mà ta xây hệ thống IR lên trên. Thường là tài liệu, nhưng cũng có thể là **memo, chương sách, đoạn văn, cảnh phim, lượt nói trong hội thoại**… Điểm chung là: số lượng **rất nhiều**."

### Slide 8–9 – *IR Basics*
🗣 **Nói:** "Sơ đồ cơ bản của một hệ IR: người dùng đưa **Query** vào **IR System**, hệ thống tìm trong **Document Collection** và trả về **tập tài liệu liên quan**. (chuyển slide 9) Với web search thì y hệt — collection là các **web pages**, kết quả là các trang web liên quan."

### Slide 10 – *What is Information Retrieval?*
🗣 **Nói:** "Quay lại định nghĩa — giờ ta xét cụm thứ hai: *unstructured nature* — phi cấu trúc nghĩa là gì?"

### Slide 11 – *Structured vs Unstructured Data*
🗣 **Nói:** "Dữ liệu **phi cấu trúc** là dữ liệu **thiếu một cấu trúc hình thức, rõ nghĩa, dễ cho máy xử lý**. Ngược lại là dữ liệu có cấu trúc kiểu cơ sở dữ liệu — như kho hàng, hồ sơ nhân sự — mà ta truy vấn bằng SQL như ví dụ bên phải: `SELECT * FROM business catalogue WHERE category = 'florist' AND city zip = 'cb1'`. Câu hỏi rõ ràng, kết quả đúng/sai tuyệt đối.
Tuy nhiên, phi cấu trúc **không có nghĩa là hoàn toàn không có cấu trúc**: văn bản vẫn có **cấu trúc tài liệu** (tiêu đề, đoạn, danh sách), **markup** như HTML, XML, và **cấu trúc ngôn ngữ** — cái này ẩn, máy khó khai thác."

### Slide 12 – *Information Needs and Relevance*
🗣 **Nói:** "Cụm thứ ba: *information need*. Có 3 khái niệm cần phân biệt:
- **Information need** — chủ đề người dùng thật sự muốn biết thêm.
- **Query** — cái người dùng gõ vào máy để diễn đạt nhu cầu đó. Query thường ngắn và không diễn đạt hết nhu cầu.
- Một tài liệu là **relevant** — liên quan — nếu **người dùng cảm thấy** nó chứa thông tin có giá trị với nhu cầu của họ.

Lưu ý: relevance được đo theo **nhu cầu**, không theo query.

Tiếp theo, bạn [Người 2] sẽ trình bày các loại nhu cầu thông tin và cách đánh giá một hệ thống IR tốt hay không."

---

## 👤 NGƯỜI 2 — Nhu cầu thông tin, đánh giá & bức tranh IR (slide 13 → 21)

### Slide 13 – *Types of information needs*
🗣 **Nói:** "Cảm ơn bạn. Nhu cầu thông tin có 3 loại chính:
- **Known-item search** — tìm một thứ cụ thể đã biết là tồn tại, ví dụ tìm lại một bài báo mình đã đọc.
- **Precise information seeking** — tìm một thông tin chính xác, ví dụ 'thủ đô của Úc là gì'.
- **Open-ended search** hay *topical search* — tìm hiểu rộng về một chủ đề, ví dụ 'tìm hiểu về biến đổi khí hậu'."

### Slide 14 – *Information scarcity vs. information abundance*
🗣 **Nói:** "Có hai kiểu khó khăn trái ngược nhau:
- **Information scarcity** — hay *needle-in-haystack*, mò kim đáy bể: thông tin hiếm, rất khó tìm. Ví dụ trên slide: câu nói đầu tiên của Lord Byron lúc 3 tuổi — một đứa bé bị đổ cà phê nóng vào chân và nói rất lịch sự 'Thank you, madam, the agony is somewhat abated'. Nhưng thật ra đó **không phải Lord Byron mà là Lord Macaulay** — cho thấy thông tin hiếm thì không chỉ khó tìm mà còn dễ sai.
- **Information abundance** — thừa thông tin: hỏi 'toxoplasmosis là gì' thì có hàng nghìn trang trả lời giống nhau. Khó khăn lúc này là **chọn** kết quả tốt nhất, không phải tìm."

### Slide 15 – *Relevance*
🗣 **Nói:** "Vậy thế nào là kết quả tốt? Một tài liệu cần: **đúng chủ đề**, **cập nhật**, **từ nguồn tin cậy**, và **thỏa mãn nhu cầu người dùng**. Câu hỏi đặt ra là làm sao **xếp hạng** tài liệu theo các yếu tố này — phần ranking sẽ học ở các bài sau."

### Slide 16 – *How well has the system performed?*
🗣 **Nói:** "Để đo chất lượng hệ thống, ta dùng hai chỉ số:
- **Precision** — độ chính xác: trong các kết quả trả về, **bao nhiêu phần là liên quan**.
- **Recall** — độ bao phủ: trong tất cả tài liệu liên quan có trong kho, **hệ thống tìm được bao nhiêu phần**.

Ví dụ: kho có 10 tài liệu liên quan, hệ thống trả về 20 kết quả, trong đó 8 cái đúng → precision = 8/20 = 40%, recall = 8/10 = 80%.
Hai chỉ số này **đánh đổi nhau**: trả về toàn bộ kho thì recall 100% nhưng precision rất thấp; chỉ trả về 1 kết quả chắc chắn đúng thì precision cao nhưng recall thấp. Cân bằng thế nào sẽ học ở lecture 5."

### Slide 17 – *IR today*
🗣 **Nói:** "IR ngày nay có 3 dạng chính:
- **Web search** — tìm trên hàng tỷ tài liệu ở hàng triệu máy. Vấn đề: thu thập trang (*spidering*), đánh chỉ mục hiệu quả, và chống **gian lận để đẩy thứ hạng** (SEO spam).
- **Enterprise search** — tìm trong tài liệu công ty, bằng sáng chế, bài báo khoa học; thường theo **chuyên ngành**, lưu trữ tập trung.
- **Personal search** — tìm email, file cá nhân, ví dụ Spotlight trên Mac, Instant Search trên Windows; yêu cầu nhẹ, chạy ngầm, hỗ trợ nhiều loại file."

### Slide 18 – *A short history of IR*
🗣 **Nói:** "Lịch sử IR theo dòng thời gian:
- **1945** — Vannevar Bush đề xuất **Memex**, một cỗ máy tưởng tượng lưu và liên kết tài liệu.
- **1950s** — thuật ngữ *Information Retrieval* do **Calvin Mooers** đặt ra; Alan Kent đưa ra cách đánh giá bằng **precision và recall** — biểu đồ nhỏ ở góc trái.
- **1960s** — **thí nghiệm Cranfield** đặt nền móng cho đánh giá IR; **Boolean IR**; hệ thống **SMART** của Salton.
- **1970s–80s** — **Vector Space Model** của Salton.
- **1990s** — hội nghị đánh giá **TREC**; **PageRank** của Google.
- **2000s** — IR đa phương tiện, đa ngôn ngữ (CLEF), hệ gợi ý (recommendation)."

### Slide 19 – *IR for non-textual media* (ảnh mèo, video, sóng âm, bản đồ)
🗣 **Nói:** "IR không chỉ cho văn bản: còn tìm kiếm **ảnh, video, âm thanh, bản đồ**."

### Slide 20 – *Similarity Searches* (TinEye, Shazam)
🗣 **Nói:** "Ví dụ là **similarity search** — tìm theo độ tương tự: **TinEye** tìm ảnh giống với ảnh bạn tải lên; **Shazam** nghe một đoạn nhạc và tìm ra bài hát. Query ở đây không phải chữ mà là chính dữ liệu."

### Slide 21 – *Areas of IR*
🗣 **Nói:** "Tóm lại các nhánh của IR:
- **Ad hoc retrieval** — người dùng gõ query, hệ thống trả tài liệu — lecture 1 đến 5.
- **Web retrieval** — lecture 8.
- Hỗ trợ duyệt và lọc: **clustering** (gom cụm, lecture 6) và **classification** (phân loại theo nhãn cố định, lecture 7).
- Xử lý tiếp kết quả bằng NLP: **trích xuất thông tin**, **tóm tắt**, **hỏi đáp**.

Bài hôm nay tập trung vào ad hoc retrieval với mô hình đơn giản nhất. Mời bạn [Người 3] trình bày mô hình Boolean."

---

## 👤 NGƯỜI 3 — Boolean Retrieval & Term-Document Matrix (slide 22 → 31)

### Trang Overview (lần 2)
🗣 **Nói:** "Cảm ơn bạn. Bây giờ chúng ta sang phần 2: *First Boolean Example*."

### Slide 22 – *Boolean Retrieval*
🗣 **Nói:** "Trong **mô hình Boolean**, query là một **biểu thức Boolean** gồm các từ, nối bằng 3 toán tử **AND, OR, NOT**. Kết quả là tài liệu **thỏa hoặc không thỏa** — không có 'thỏa một nửa'. Ta sẽ dùng ví dụ về các vở kịch của Shakespeare."

### Slide 23 – *Brutus AND Caesar AND NOT Calpurnia*
🗣 **Nói:** "Câu hỏi: **vở kịch nào của Shakespeare chứa từ Brutus và Caesar, nhưng không chứa Calpurnia?**
Cách ngây thơ nhất: **quét tuyến tính toàn bộ văn bản** — kiểu lệnh `grep`. Với Shakespeare thì vẫn ổn vì toàn bộ tác phẩm dưới 1 triệu từ. Nhưng với kho lớn hơn thì không khả thi — ta cần **index**, tức là chỉ mục.
**Indexing** là bước làm **offline**, chạy trước: thu thập thông tin từ nào xuất hiện ở tài liệu nào, để lúc tìm kiếm chỉ cần tra chỉ mục đã tính sẵn."

### Slide 24 – *The term-document incidence matrix*
🗣 **Nói:** "Cách chỉ mục đầu tiên: **ma trận term-document incidence**. Mỗi **hàng** là một từ — Shakespeare dùng khoảng 32 nghìn từ khác nhau; mỗi **cột** là một vở kịch. Ô (t, d) bằng **1** nếu vở d chứa từ t, bằng **0** nếu không.
Ví dụ: hàng *Calpurnia* chỉ có 1 ở cột *Julius Caesar* — chỉ vở đó nhắc đến Calpurnia, vợ của Caesar."

### Slide 25–27 – *Query "Brutus AND Caesar AND NOT Calpurnia"*
> 3 slide là các bước hiệu ứng — chỉ tay vào từng hàng khi nói. Đây là **điểm nhấn** của phần này, nói chậm.

🗣 **Nói:** "Để trả lời query, mỗi từ cho ta một **vector bit** — chính là hàng của nó trong ma trận:
- Brutus: `1 1 0 1 0 0`
- Caesar: `1 1 0 1 1 1`
- Calpurnia: `0 1 0 0 0 0` → lấy **NOT**, đảo bit thành `1 0 1 1 1 1` (slide 26).

Rồi lấy **AND từng bit** của 3 vector (slide 27):
`110100 AND 110111 AND 101111 = 100100`.
Bit 1 ở vị trí thứ nhất và thứ tư → kết quả là **Antony and Cleopatra** và **Hamlet**. Phép AND bit rất nhanh với máy tính."

### Slide 28 – *The results: two documents*
🗣 **Nói:** "Kiểm tra lại: trong *Antony and Cleopatra*, Agrippa kể Antony khóc khi thấy *Julius Caesar* chết và khi thấy *Brutus* bị giết. Trong *Hamlet*, Polonius nói 'tôi từng đóng vai Julius Caesar… *Brutus* đã giết tôi'. Cả hai đều có Brutus và Caesar, và không có Calpurnia — kết quả đúng."

### Slide 29 – *Bigger collections*
🗣 **Nói:** "Nhưng với kho lớn thì sao? Giả sử **N = 1 triệu tài liệu**, mỗi tài liệu khoảng 1000 từ → **1 tỷ token**, khoảng **6 GB** văn bản. Giả sử có **M = 500 nghìn từ khác nhau**. Ma trận sẽ có 500.000 × 1.000.000 = **nửa nghìn tỷ ô** 0 và 1 — quá lớn."

### Slide 30 – *Can't build the Term-Document incidence matrix*
🗣 **Nói:** "Nhận xét quan trọng: ma trận này **rất thưa**. Mỗi tài liệu chỉ có khoảng 1000 từ, nên tổng số ô bằng 1 **không quá 1 tỷ** — tức hơn 99,8% là số 0, lưu số 0 là lãng phí.
→ Cách tốt hơn: **chỉ lưu những gì có xuất hiện**. Ngoài ra ma trận còn không hỗ trợ truy vấn phức tạp như **proximity search** — tìm hai từ đứng gần nhau. Vì vậy ta chuyển sang cấu trúc tốt hơn: **inverted index**."

### Slide 31 – *The inverted index*
🗣 **Nói:** "**Inverted index** — chỉ mục ngược — gồm 2 phần:
- **Dictionary** — từ điển các term, còn gọi là *lexicon* hay *vocabulary*.
- Với mỗi term, một **postings list** — danh sách ID các tài liệu chứa term đó, **sắp xếp tăng dần**.

Ví dụ: Brutus xuất hiện ở tài liệu 1, 2, 4, 11, 31, 45, 173, 174; Calpurnia ở 2, 31, 54, 101. Gọi là 'ngược' vì thay vì *tài liệu → các từ*, ta lưu *từ → các tài liệu*.

Có chỉ mục rồi, vậy xử lý một query trên nó thế nào? Mời bạn [Người 4]."

---

## 👤 NGƯỜI 4 — Xử lý truy vấn & Boolean trong thực tế (slide 32 → 42)

### Slide 32 – *Processing Boolean Queries: conjunctive queries*
🗣 **Nói:** "Cảm ơn bạn. Xét query đơn giản **Brutus AND Calpurnia**. Cách làm: lấy postings list của hai từ rồi tìm **phần giao**:
- Brutus: 1 2 4 11 31 45 173 174
- Calpurnia: 2 31 54 101
- Giao: **2 và 31**.

Lưu ý quan trọng: cách này **chỉ hiệu quả khi postings list đã được sắp xếp**."

### Slide 33 – *Algorithm for intersection of two postings*
> Trong PDF bị mất ký hiệu: dòng 2 đúng là `while p1 ≠ NIL and p2 ≠ NIL`; dòng 7 là `else if`; mũi tên `←` là phép gán.

🗣 **Nói:** "Thuật toán **INTERSECT** dùng **hai con trỏ** p1, p2, mỗi con trỏ đi trên một list:
- Nếu hai docID **bằng nhau** → thêm vào kết quả, cả hai con trỏ cùng tiến.
- Nếu docID của p1 **nhỏ hơn** → tiến p1.
- Ngược lại → tiến p2.
- Lặp cho đến khi một list hết.

Chạy thử: 1 và 2 → tiến Brutus; 2 và 2 → **bằng, lấy 2**; 4 và 31 → tiến Brutus; 11 → tiến; 31 và 31 → **lấy 31**; 45 và 54 → tiến Brutus; 173 và 54 → tiến Calpurnia; 173 và 101 → tiến Calpurnia → hết list. Kết quả {2, 31}. Giống thao tác 'merge' trong merge sort."

### Slide 34 – *Complexity of the Intersection Algorithm*
🗣 **Nói:** "Độ phức tạp: mỗi bước có ít nhất một con trỏ tiến lên, nên số bước **tối đa bằng tổng độ dài hai list**, tức **O(x + y)**. Trường hợp xấu nhất một từ có mặt ở mọi tài liệu thì là **O(N)** với N là số tài liệu. Quét tuyến tính cũng là O(N), nhưng trên thực tế cách này **nhanh hơn rất nhiều**, vì postings list thường ngắn hơn N rất nhiều, và ta không phải đọc lại toàn bộ văn bản."

### Slide 35 – *Query Optimisation: conjunctive terms*
🗣 **Nói:** "Khi query có nhiều AND, ví dụ **Brutus AND Caesar AND Calpurnia**, thứ tự giao ảnh hưởng tới tốc độ. Nguyên tắc: **xử lý term có document frequency nhỏ nhất trước** — số bên cạnh mỗi từ: Brutus 8, Caesar 9, Calpurnia 4.
→ Thực hiện **(Calpurnia AND Brutus) AND Caesar**. Lý do: kết quả trung gian **không bao giờ dài hơn list ngắn nhất**, nên bắt đầu từ list ngắn thì mọi bước sau đều ít việc hơn. Ở đây Calpurnia AND Brutus chỉ còn {2, 31}, giao tiếp với Caesar rất nhanh."

### Slide 36 – *Query Optimisation: disjunctive terms*
🗣 **Nói:** "Nếu query có cả OR, ví dụ **(maddening OR crowd) AND (ignoble OR strife) AND (killed OR slain)**: vẫn xử lý các cụm theo **kích thước tăng dần**. Kích thước một cụm OR được **ước lượng bằng tổng tần suất** các từ trong cụm — đây là ước lượng **dè dặt**, tức là giới hạn trên, vì hai từ có thể cùng xuất hiện trong một tài liệu."

### Slide 37 – *Practical Boolean Search*
🗣 **Nói:** "Trong thực tế, Boolean search được các nhà cung cấp thông tin thương mại lớn dùng từ **những năm 1960 đến 1990**. Đặc điểm: ngôn ngữ truy vấn phức tạp, query dài; có **mô hình Boolean mở rộng** với **toán tử proximity** — yêu cầu hai từ đứng gần nhau trong khoảng vài từ, trong cùng câu hoặc cùng đoạn. Nhược điểm: **kết quả không được xếp hạng**."

### Slide 38 – *Example: Westlaw*
🗣 **Nói:** "Ví dụ tiêu biểu là **Westlaw** — dịch vụ tra cứu pháp lý thương mại lớn nhất, khoảng **500 nghìn người đăng ký**. Westlaw có cả Boolean search và ranked retrieval, nhưng xếp hạng chỉ theo **thời gian**. Query do chuyên gia viết rất cẩn thận và **chỉnh dần từng bước**."

### Slide 39 – *Westlaw Queries/Information Needs*
🗣 **Nói:** "Ví dụ đầu tiên: `"trade secret" /s disclos! /s prevent /s employe!` — tìm các lý thuyết pháp lý về **ngăn nhân viên cũ tiết lộ bí mật kinh doanh** cho công ty đối thủ.
Ví dụ cuối: `host! /p (responsib! liab!) /p (intoxicat! drunk!) /p guest` — tìm các vụ án về **trách nhiệm của chủ nhà với khách say rượu**.
Ta thấy query rất dài và chính xác — khác hẳn cách ta gõ Google."

### Slide 40 – *Comments on WestLaw*
🗣 **Nói:** "Giải thích cú pháp:
- `/3` — trong vòng 3 từ; `/s` — cùng câu; `/p` — cùng đoạn.
- `!` là **ký tự đại diện**: `disclos!` khớp disclose, disclosure…
- **Dấu cách là OR**, không phải AND — chuẩn trước thời Google. Nên `responsib! liab!` nghĩa là responsibility hoặc liability.

Tại sao dân chuyên nghiệp như luật sư vẫn thích Boolean? Vì 3 lý do: **precision** — chính xác, **transparency** — minh bạch, biết vì sao tài liệu được trả về, và **control** — kiểm soát hoàn toàn query."

### Slide 41 – *Does Google use the Boolean Model?*
🗣 **Nói:** "Vậy Google có dùng Boolean không? Mặc định, query `w1 w2 … wn` được hiểu là **w1 AND w2 AND … AND wn**. Nhưng đôi khi kết quả **không chứa đủ các từ**, vì:
- trang chứa **biến thể** của từ — dạng từ khác, lỗi chính tả, từ đồng nghĩa;
- query quá dài;
- AND cho ra quá ít kết quả nên Google nới lỏng;
- từ đó nằm trong **anchor text** — chữ của link từ trang khác trỏ tới.

Khác biệt lớn nhất: **Google xếp hạng kết quả**, còn Boolean thuần chỉ trả về một tập **không có thứ tự**. Đây là hạn chế chính của Boolean, và là động lực cho các mô hình xếp hạng ở các bài sau."

### Slide 42 – *Reading* + Tổng kết
🗣 **Nói:** "Tài liệu đọc thêm: sách *Introduction to Information Retrieval* của Manning, Raghavan và Schütze, chương 1.
**Tóm tắt bài:**
1. IR là tìm tài liệu phi cấu trúc thỏa nhu cầu thông tin trong kho lớn; đánh giá bằng precision và recall.
2. Mô hình Boolean: query là biểu thức AND/OR/NOT, kết quả đúng/sai, không xếp hạng.
3. Ma trận term-document quá lớn và thưa → dùng **inverted index** với postings list sắp xếp.
4. Query xử lý bằng thuật toán giao hai con trỏ O(x+y), tối ưu bằng cách xử lý term hiếm trước.

Phần trình bày của nhóm em đến đây là hết. Cảm ơn thầy và các bạn đã lắng nghe, nhóm em sẵn sàng nhận câu hỏi."

---

## ❓ Câu hỏi có thể bị hỏi (ai phụ trách phần nào trả lời phần đó)

| Câu hỏi | Gợi ý trả lời | Người |
|---|---|---|
| IR khác truy vấn database (SQL) thế nào? | SQL: dữ liệu có cấu trúc, kết quả đúng/sai tuyệt đối. IR: dữ liệu phi cấu trúc, kết quả là "liên quan" theo cảm nhận người dùng, thường có xếp hạng. | 1 |
| Query khác information need chỗ nào? | Need là điều người dùng thật sự muốn biết; query chỉ là vài từ họ gõ, thường không diễn đạt đủ. Relevance đo theo need. | 1 |
| Tại sao không thể vừa precision cao vừa recall cao? | Trả nhiều kết quả thì bao phủ hơn nhưng lẫn rác; trả ít thì chính xác nhưng bỏ sót → đánh đổi. | 2 |
| Tại sao gọi là inverted index? | Thay vì lưu tài liệu → danh sách từ, ta đảo lại: từ → danh sách tài liệu. | 3 |
| NOT xử lý trên postings list thế nào? | Với `A AND NOT B`: duyệt hai con trỏ như intersect, nhưng chỉ lấy docID có trong A mà **không** có trong B. | 3 / 4 |
| OR trên postings list làm thế nào? | Hợp hai list đã sắp xếp (merge), cũng O(x+y). | 4 |
| Tại sao postings list phải sắp xếp? | Để dùng hai con trỏ chạy một lượt; nếu không sắp xếp thì phải so từng cặp, O(x·y). | 4 |
| Nhược điểm chính của Boolean? | Không xếp hạng; khó viết query cho người thường; dễ ra quá nhiều hoặc quá ít kết quả. | 4 |
