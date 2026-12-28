package tr.audit;
import java.util.*;
import java.math.BigDecimal;

final class Engine {
    record Invoice(String vkn,String no,String total,String base,String rate,String vat){}
    record Request(String title,List<Invoice> ledger,List<Invoice> partner){}
    record Entry(String vkn,String no,long left,long right,int a,int b,List<String> flags,List<Invoice> ledger,List<Invoice> partner){}
    record Result(List<Entry> rows,Map<String,Integer> counts,long net,long absolute){}
    static void require(boolean ok,String message){
        if(!ok) throw new IllegalArgumentException(message);
    }
    static long cents(String s){
        require(s!=null&&s.matches("-?[0-9]{1,9}([.,][0-9]{1,2})?"),"Geçersiz tutar");
        return new BigDecimal(s.replace(',','.')).movePointRight(2).longValueExact();
    }
    static final class Group {
        List<Invoice> a=new ArrayList<>(),b=new ArrayList<>();
        long left,right;
        boolean vatIssue;
        void add(Invoice i,boolean own){
            long n=cents(i.total);
            if(own){a.add(i);left+=n;}else{b.add(i);right+=n;}
            if(!List.of(i.base,i.rate,i.vat).stream().allMatch(String::isBlank)){
                require(i.rate.matches("[0-9]{1,2}"),"KDV oranı tam sayı olmalı");
                long base=cents(i.base),vat=cents(i.vat);
                long product=base*Integer.parseInt(i.rate);
                long expected=Long.signum(product)*((Math.abs(product)+50)/100);
                vatIssue|=expected!=vat||base+vat!=n;
            }
        }
        Entry entry(){
            List<String> flags=new ArrayList<>();
            if(a.size()>1||b.size()>1)flags.add("Mükerrer");
            if(a.isEmpty())flags.add("Yalnız karşı taraf");
            else if(b.isEmpty())flags.add("Yalnız defter");
            else if(left!=right)flags.add("Tutar farkı");
            if(vatIssue) flags.add("KDV kontrolü");
            Invoice i=(a.isEmpty()?b:a).getFirst();
            return new Entry(i.vkn,i.no,left,right,a.size(),b.size(),flags,a,b);
        }
    }
    static Result run(Request r){
        Map<String,Group> groups=new LinkedHashMap<>();
        for(int side=0;side<2;side++){
            var list=side==0?r.ledger:r.partner;
            require(list!=null&&!list.isEmpty()&&list.size()<=2000,"Her liste 1–2.000 satır olmalı.");
            int row=1;
            for(var i:list){
                row++;
                try{
                    require(i.vkn.matches("[0-9]{10}")&&i.no.matches("[A-Za-z0-9][A-Za-z0-9._/-]{0,49}"),"VKN veya fatura numarası geçersiz");
                    groups.computeIfAbsent(i.vkn+"-"+i.no.toUpperCase(Locale.ROOT),k->new Group()).add(i,side==0);
                }catch(IllegalArgumentException|NullPointerException e){
                    throw new IllegalArgumentException((side==0?"Defter":"Karşı taraf")+" · "+row+". satır · "+(e instanceof NullPointerException?"Eksik alan":e.getMessage()));
                }
            }
        }
        var rows=groups.values().stream().map(Group::entry).sorted(Comparator
            .comparing((Entry e)->e.flags.isEmpty()).thenComparingLong(e->-Math.abs(e.left-e.right))).toList();
        Map<String,Integer> counts=new TreeMap<>();
        long net=0,absolute=0;
        for(var e:rows){
            net+=e.left-e.right;absolute+=Math.abs(e.left-e.right);
            for(String f:e.flags)counts.merge(f,1,Integer::sum);
        }
        return new Result(rows,counts,net,absolute);
    }
}
