-- Ratings for each check, for the accuracy report of F8 (design 06). The founder runs it. It changes nothing.
select f.check_id, f.class, b.source, count(f.rating) as rated,
       count(*) filter (where f.rating = 'helpful')     as helpful,
       count(*) filter (where f.rating = 'not_helpful') as not_helpful,
       count(*) filter (where f.rating = 'wrong')       as wrong
from bill_findings f join bills b on b.id = f.bill_id
group by 1, 2, 3 having count(f.rating) >= 10
order by wrong desc, 1, 2, 3;
