alter table rooms drop constraint rooms_rate_check, add constraint rooms_rate_check check(rate between .25 and 4);
