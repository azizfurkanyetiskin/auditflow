from urllib.request import build_opener,HTTPCookieProcessor,Request
from urllib.error import HTTPError
import json,uuid
def client():
    session=build_opener(HTTPCookieProcessor())
    def call(route,body=None,method=None,status=200):
        req=Request('http://127.0.0.1:8789/api/'+route,json.dumps(body).encode() if body else None,method=method,headers={'Content-Type':'application/json','X-AuditFlow':'1'})
        try:
            with session.open(req) as res:
                assert status==res.status
                return json.loads(res.read() or b'null')
        except HTTPError as e:
            assert status==e.code,(route,e.code,e.read())
    return call
def acc():return dict(title='Test',login='u'+uuid.uuid4().hex,password=uuid.uuid4().hex)
a,b,c=client(),client(),client()
a('register',acc());b('register',acc())
employee=acc()
a('members',employee);c('login',employee)
i=dict(vkn='0123456789',no='AF1',total='20',base='',rate='',vat='')
rid='reports/'+a('reports',dict(title='Aralık',ledger=[i],partner=[i]))['id']
assert not b('reports')
b(rid,status=404);b(rid,method='DELETE')
assert c(rid)['net']==0
c(rid,method='DELETE',status=403)
c('events',status=403);c('members',acc(),status=403)
a(rid,method='DELETE');a(rid,status=404)
a('logout',method='POST');a('reports',status=401)
print('Company isolation, auditor permissions, archiving, deletion and logout passed.')
