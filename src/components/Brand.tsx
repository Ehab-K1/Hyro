export function Brand({ size = 36 }: { size?: number }) {
  return (
    <div className="brand" role="img" aria-label="Hyro">
      <svg className="hyro-word" width={size * 2.6} height={size * 1.3} viewBox="-3 -3 420 211" aria-hidden="true">
        <path fill="currentColor" fillRule="evenodd" d="M0 0H40V53C49 42 59 39 70 39C94 39 109 56 109 82V157H69V87C69 67 40 67 40 87V157H0Z M115 46H153V105C153 124 184 124 184 105V46H219V153C219 185 202 202 172 202H151C161 191 161 178 151 167H169C180 167 184 162 184 152V145C175 151 166 153 158 153C133 153 115 134 115 107Z M227 46H261V61C271 48 282 42 298 44V83C274 80 266 91 266 110V157H227Z M355 43A59 59 0 1 0 355 161A59 59 0 1 0 355 43M355 80A22 22 0 1 0 355 124A22 22 0 1 0 355 80"/>
        <circle className="hyro-dot" cx="132" cy="184.5" r="20" fill="#ff692b"/>
      </svg>
    </div>
  );
}
